import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { fetchAll } from '@/lib/saas/fetch-all'
import { computeAccess, monthlyPrice, type PlanRow, type SubscriptionRow } from '@/lib/saas/access'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { minutesToTarget } from '@/lib/saas/support'

const DAY = 86_400_000

/**
 * GET /api/platform/overview — the admin console home: revenue, paying
 * clients, trials, tickets, the trial-to-paid funnel and what needs action.
 */
export async function GET() {
  try {
    await requirePlatformAdmin()
    const db = supabaseAdmin()
    const now = new Date()
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
    const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString()
    const since90 = new Date(now.getTime() - 90 * DAY).toISOString()

    const [accRows, subRows, planRes, setRes, ticketRes, reqRes, payMonthRows, payPrevRows, waRows, convRows] = await Promise.all([
      fetchAll<{ id: string; name: string; created_at: string }>((f, t) =>
        db.from('accounts').select('id, name, created_at').order('created_at', { ascending: false }).range(f, t),
      ),
      fetchAll<Record<string, unknown>>((f, t) => db.from('account_subscriptions').select('*').order('account_id').range(f, t)),
      db.from('plans').select('*'),
      db.from('platform_settings').select('grace_days, extra_seat_price, support_reply_hours').eq('id', 1).maybeSingle(),
      db
        .from('support_tickets')
        .select('id, number, subject, status, priority, account_id, last_message_at, accounts(name)')
        .in('status', ['open', 'pending'])
        .order('last_message_at', { ascending: true })
        .limit(200),
      db
        .from('upgrade_requests')
        .select('id, kind, plan_id, extra_seats, method, note, created_at, account_id, accounts(name)')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50),
      fetchAll<{ amount: unknown; currency: string }>((f, t) =>
        db.from('payment_records').select('amount, currency').gte('created_at', monthStart).order('id').range(f, t),
      ),
      fetchAll<{ amount: unknown; currency: string }>((f, t) =>
        db.from('payment_records').select('amount, currency').gte('created_at', prevMonthStart).lt('created_at', monthStart).order('id').range(f, t),
      ),
      fetchAll<{ account_id: string }>((f, t) => db.from('whatsapp_config').select('account_id').order('account_id').range(f, t)),
      fetchAll<{ account_id: string }>((f, t) => db.from('conversations').select('account_id').gte('created_at', since90).order('id').range(f, t), { max: 50_000 }),
    ])
    const accRes = { data: accRows }
    const subRes = { data: subRows }
    const payMonth = { data: payMonthRows }
    const payPrev = { data: payPrevRows }
    const waRes = { data: waRows }
    const firstMsg = { data: convRows }

    const graceDays = setRes.data?.grace_days ?? 5
    const seatPrice = Number(setRes.data?.extra_seat_price ?? 9)
    const replyHours = setRes.data?.support_reply_hours ?? 4
    const plans = new Map((planRes.data ?? []).map((p) => [p.id as string, p as PlanRow]))
    const subs = new Map((subRes.data ?? []).map((s) => [s.account_id as string, s as unknown as SubscriptionRow]))
    const names = new Map((accRes.data ?? []).map((a) => [a.id as string, a.name as string]))

    let mrr = 0
    let paying = 0
    let trials = 0
    const trialsEnding: { id: string; name: string; daysLeft: number; plan: string | null }[] = []
    for (const a of accRes.data ?? []) {
      const sub = subs.get(a.id) ?? null
      const plan = sub ? plans.get(sub.plan_id) ?? null : null
      const access = computeAccess(sub, plan, { graceDays, now })
      if (access.state === 'active' || access.state === 'grace') {
        paying++
        mrr += monthlyPrice(plan, sub, seatPrice) ?? 0
      } else if (access.state === 'trialing') {
        trials++
        if ((access.daysLeft ?? 99) <= 3) trialsEnding.push({ id: a.id, name: a.name, daysLeft: access.daysLeft ?? 0, plan: plan?.name ?? null })
      }
    }

    // Revenue figures are in USD; payments in other currencies are left out of the totals.
    const sum = (rows: { amount: unknown; currency: string }[] | null) =>
      (rows ?? []).filter((r) => r.currency === 'USD').reduce((t, r) => t + (Number(r.amount) || 0), 0)

    // Tickets past the reply target: open tickets (waiting on Guardify).
    const openTickets = (ticketRes.data ?? []).filter((t) => t.status === 'open')
    const late = openTickets.filter((t) => minutesToTarget(t.last_message_at as string, replyHours, now) < 0)

    // Funnel over sign-ups in the last 90 days.
    const recent = (accRes.data ?? []).filter((a) => a.created_at >= since90)
    const withWa = new Set((waRes.data ?? []).map((r) => r.account_id as string))
    const withConv = new Set((firstMsg.data ?? []).map((r) => r.account_id as string))
    const funnel = {
      signedUp: recent.length,
      connectedWhatsApp: recent.filter((a) => withWa.has(a.id)).length,
      firstConversation: recent.filter((a) => withConv.has(a.id)).length,
      paying: recent.filter((a) => {
        const s = subs.get(a.id)
        return s?.status === 'active'
      }).length,
    }

    return NextResponse.json({
      kpis: {
        mrr: Math.round(mrr * 100) / 100,
        receivedThisMonth: Math.round(sum(payMonth.data) * 100) / 100,
        receivedLastMonth: Math.round(sum(payPrev.data) * 100) / 100,
        paying,
        trials,
        trialsEndingSoon: trialsEnding.length,
        openTickets: openTickets.length,
        lateTickets: late.length,
        openRequests: reqRes.data?.length ?? 0,
        workspaces: accRes.data?.length ?? 0,
      },
      funnel,
      requests: reqRes.data ?? [],
      trialsEnding: trialsEnding.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 10),
      lateTickets: late.slice(0, 10).map((t) => ({
        id: t.id,
        number: t.number,
        subject: t.subject,
        account: names.get(t.account_id as string) ?? null,
        minutesLate: -minutesToTarget(t.last_message_at as string, replyHours, now),
      })),
      newest: (accRes.data ?? []).slice(0, 6).map((a) => {
        const sub = subs.get(a.id) ?? null
        const plan = sub ? plans.get(sub.plan_id) ?? null : null
        return { id: a.id, name: a.name, created_at: a.created_at, plan: plan?.name ?? null, access: computeAccess(sub, plan, { graceDays, now }) }
      }),
    })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
