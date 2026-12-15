import type { SupabaseClient } from '@supabase/supabase-js'

import { brandOf } from '@/lib/brand'
import { decrypt } from '@/lib/whatsapp/encryption'
import { getPricingAnalytics } from '@/lib/whatsapp/meta-api'
import { readPricingPoints, summarizeCosts } from '@/lib/whatsapp/pricing'
import { resolveConversationByPhone } from '@/lib/whatsapp/resolve-conversation'
import { sendMessageToConversation } from '@/lib/whatsapp/send-message'
import { csatStats } from './csat'
import { loadGrowthSettings } from './settings'
import { WEEKLY_REPORT_TEMPLATE } from './weekly-report-template'

export { WEEKLY_REPORT_TEMPLATE }


export interface WeeklyStats {
  rangeLabel: string
  newChats: number
  tapmetic: number
  guardify: number
  paidOrders: number
  paidValue: number
  currency: string
  spend: number | null
  spendCurrency: string
  ratingAverage: number | null
  ratingCount: number
}

const BEIRUT = 'Asia/Beirut'

/** "8–14 Dec" style label for the 7 days ending at `end`. */
export function rangeLabel(end: Date): string {
  const start = new Date(end.getTime() - 7 * 86_400_000)
  const last = new Date(end.getTime() - 86_400_000) // label the 7 days up to yesterday
  const d = (x: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: BEIRUT, ...o }).format(x)
  const sameMonth = d(start, { month: 'short' }) === d(last, { month: 'short' })
  return sameMonth
    ? `${d(start, { day: 'numeric' })}–${d(last, { day: 'numeric', month: 'short' })}`
    : `${d(start, { day: 'numeric', month: 'short' })} – ${d(last, { day: 'numeric', month: 'short' })}`
}

const money = (n: number, c: string) => {
  try {
    const digits = n < 100 ? 2 : 0
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: c, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
  } catch {
    return `${n.toFixed(2)} ${c}`
  }
}

/** The eight template parameters, in order. */
export function weeklyReportParams(s: WeeklyStats): string[] {
  return [
    s.rangeLabel,
    String(s.newChats),
    String(s.tapmetic),
    String(s.guardify),
    String(s.paidOrders),
    money(s.paidValue, s.currency),
    s.spend == null ? 'not available' : money(s.spend, s.spendCurrency),
    s.ratingAverage == null ? 'no ratings yet' : `${s.ratingAverage}/5 (${s.ratingCount})`,
  ]
}

/**
 * True when the report is due: Monday from 08:00 Beirut time, and not
 * yet sent since that Monday 08:00.
 */
export function weeklyReportDue(now: Date, lastSentAt: string | null): boolean {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: BEIRUT,
      weekday: 'short',
      hour: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  if (parts.weekday !== 'Mon' || Number(parts.hour) < 8) return false
  if (!lastSentAt) return true
  // Already sent within the last 20 hours → this Monday is done.
  return now.getTime() - new Date(lastSentAt).getTime() > 20 * 3_600_000
}

export async function collectWeeklyStats(db: SupabaseClient, accountId: string, end: Date): Promise<WeeklyStats> {
  const since = new Date(end.getTime() - 7 * 86_400_000).toISOString()
  const until = end.toISOString()
  const [{ data: convs }, { data: deals }, { data: ratings }, { data: account }] = await Promise.all([
    db
      .from('conversations')
      .select('id, contacts(contact_tags(tags(name)))')
      .eq('account_id', accountId)
      .gte('created_at', since)
      .lt('created_at', until)
      .limit(5000),
    db
      .from('deals')
      .select('value, pipeline_stages!inner(name)')
      .eq('account_id', accountId)
      .gte('updated_at', since)
      .lt('updated_at', until)
      .limit(5000),
    db.from('csat_ratings').select('score').eq('account_id', accountId).gte('created_at', since).lt('created_at', until),
    db.from('accounts').select('default_currency').eq('id', accountId).maybeSingle(),
  ])

  let tapmetic = 0
  let guardify = 0
  for (const c of (convs ?? []) as unknown as { contacts: { contact_tags: { tags: { name: string } | null }[] } | null }[]) {
    const tags = (c.contacts?.contact_tags ?? []).map((t) => t.tags).filter((t): t is { name: string } => !!t)
    const b = brandOf(tags)
    if (b === 'tapmetic') tapmetic++
    else if (b === 'guardify') guardify++
  }
  const paid = ((deals ?? []) as unknown as { value: number | null; pipeline_stages: { name: string } | null }[]).filter((d) => {
    const n = d.pipeline_stages?.name?.toLowerCase() ?? ''
    return n.startsWith('paid') || n.startsWith('won') || n.startsWith('delivered')
  })
  const rating = csatStats(((ratings ?? []) as { score: number }[]).map((r) => r.score))

  let spend: number | null = null
  let spendCurrency = 'USD'
  try {
    const { data: cfg } = await db.from('whatsapp_config').select('waba_id, access_token').eq('account_id', accountId).maybeSingle()
    if (cfg?.waba_id && cfg.access_token) {
      const endUnix = Math.floor(end.getTime() / 1000)
      const res = await getPricingAnalytics({
        wabaId: cfg.waba_id,
        accessToken: decrypt(cfg.access_token),
        start: endUnix - 7 * 86_400,
        end: endUnix,
      })
      spendCurrency = res.currency ?? 'USD'
      spend = summarizeCosts(readPricingPoints(res.body), { days: 7, nowUnix: endUnix, currency: spendCurrency }).totalCost
    }
  } catch (err) {
    console.error('[weekly-report] spend lookup failed:', err instanceof Error ? err.message : err)
  }

  return {
    rangeLabel: rangeLabel(end),
    newChats: (convs ?? []).length,
    tapmetic,
    guardify,
    paidOrders: paid.length,
    paidValue: paid.reduce((a, d) => a + Number(d.value ?? 0), 0),
    currency: (account?.default_currency as string | undefined) || 'USD',
    spend,
    spendCurrency,
    ratingAverage: rating.average,
    ratingCount: rating.count,
  }
}

/** Sends the report to the account's report phones. Returns how many got it. */
export async function sendWeeklyReport(db: SupabaseClient, accountId: string, now = new Date()): Promise<number> {
  const settings = await loadGrowthSettings(db, accountId)
  if (!settings.weekly_report_phones.length) return 0
  const stats = await collectWeeklyStats(db, accountId, now)
  const params = weeklyReportParams(stats)
  let sent = 0
  for (const phone of settings.weekly_report_phones) {
    try {
      const conv = await resolveConversationByPhone(db, accountId, phone, null)
      await sendMessageToConversation(db, accountId, {
        conversationId: conv.conversationId,
        messageType: 'template',
        templateName: settings.weekly_report_template,
        templateLanguage: WEEKLY_REPORT_TEMPLATE.language,
        templateParams: params,
      })
      sent++
    } catch (err) {
      console.error('[weekly-report] send failed:', err instanceof Error ? err.message : err)
    }
  }
  return sent
}

/** Cron entry point: sends every due account's report once. Never throws. */
export async function runDueWeeklyReports(db: SupabaseClient, now = new Date()): Promise<number> {
  try {
    const { data } = await db
      .from('growth_settings')
      .select('account_id, weekly_report_last_sent_at')
      .eq('weekly_report_enabled', true)
    let total = 0
    for (const row of data ?? []) {
      if (!weeklyReportDue(now, row.weekly_report_last_sent_at)) continue
      // Claim first so overlapping cron runs can't double-send.
      const { data: claimed } = await db
        .from('growth_settings')
        .update({ weekly_report_last_sent_at: now.toISOString() })
        .eq('account_id', row.account_id)
        .or(
          row.weekly_report_last_sent_at
            ? `weekly_report_last_sent_at.eq.${row.weekly_report_last_sent_at}`
            : 'weekly_report_last_sent_at.is.null',
        )
        .select('account_id')
      if (!claimed?.length) continue
      total += await sendWeeklyReport(db, row.account_id, now)
    }
    return total
  } catch (err) {
    console.error('[weekly-report] run failed:', err instanceof Error ? err.message : err)
    return 0
  }
}
