import type { SupabaseClient } from '@supabase/supabase-js'

import { brandOf } from '@/lib/brand'
import { sendInteractiveButtons, sendTextMessage } from '@/lib/whatsapp/meta-api'
import { pickAssignee, type AssignCandidate } from './assign'
import { CSAT_THANKS, parseCsatReply } from './csat'
import { orderNotes, orderSummaryLine, parseOrderResponse, type OrderAnswers } from './order-form'
import { pushBody, sendPush } from './push'
import { growthSend } from './send'
import { loadGrowthSettings, type GrowthSettings } from './settings'

export interface GrowthInboundArgs {
  accountId: string
  contactId: string
  conversationId: string
  /** Owner of the WhatsApp config, used as the author of rows we create. */
  ownerUserId: string
  wamid: string
  messageType: string
  contentText: string | null
  interactiveReplyId: string | null
  /** Raw `interactive` object from Meta (for nfm_reply order forms). */
  interactive?: unknown
  contactName: string | null
}

export interface GrowthInboundResult {
  /** True when the message was a rating tap or an order form — skip flows, automations and AI. */
  consumed: boolean
  order?: OrderAnswers
}

/** `response_json` of a completed WhatsApp Flow, if this message is one. */
export function nfmResponseJson(interactive: unknown): string | null {
  const i = interactive as { type?: string; nfm_reply?: { response_json?: unknown } } | null
  if (i?.type !== 'nfm_reply') return null
  const r = i.nfm_reply?.response_json
  return typeof r === 'string' ? r : r != null ? JSON.stringify(r) : null
}

/**
 * Everything the growth features do when a customer message arrives.
 * Runs inside the WhatsApp webhook after the message is stored; every
 * step is independent and best-effort, and nothing here throws.
 */
export async function handleGrowthInbound(db: SupabaseClient, a: GrowthInboundArgs): Promise<GrowthInboundResult> {
  const settings = await loadGrowthSettings(db, a.accountId)
  const result: GrowthInboundResult = { consumed: false }

  await step('wake snoozed chat', () =>
    db
      .from('conversations')
      .update({ snoozed_until: null })
      .eq('id', a.conversationId)
      .eq('account_id', a.accountId)
      .not('snoozed_until', 'is', null),
  )

  // A customer writing again brings a hidden chat back into the inbox.
  await step('unhide chat', () =>
    db
      .from('conversations')
      .update({ hidden_at: null })
      .eq('id', a.conversationId)
      .eq('account_id', a.accountId)
      .not('hidden_at', 'is', null),
  )

  const score = parseCsatReply(a.interactiveReplyId)
  if (score != null) {
    result.consumed = true
    await step('record rating', () => recordRating(db, a, score))
  }

  const nfm = nfmResponseJson(a.interactive)
  if (nfm) {
    result.consumed = true
    const order = parseOrderResponse(nfm)
    if (order) {
      result.order = order
      await step('save order form', () => saveOrder(db, a, order))
    }
  }

  await step('auto-assign', () => autoAssign(db, a, settings))

  await step('push', async () => {
    const { data: conv } = await db
      .from('conversations')
      .select('assigned_agent_id')
      .eq('id', a.conversationId)
      .maybeSingle()
    const who = a.contactName || 'Customer'
    const text = result.order ? orderSummaryLine(result.order) : a.contentText || `[${a.messageType}]`
    await sendPush(db, {
      accountId: a.accountId,
      userIds: conv?.assigned_agent_id ? [conv.assigned_agent_id] : undefined,
      payload: {
        title: who,
        body: pushBody(text),
        url: `/inbox?c=${a.conversationId}`,
        tag: `conv-${a.conversationId}`,
      },
    })
  })

  return result
}

async function step(name: string, fn: () => PromiseLike<unknown>) {
  try {
    await fn()
  } catch (err) {
    console.error(`[growth] ${name} failed:`, err instanceof Error ? err.message : err)
  }
}

async function recordRating(db: SupabaseClient, a: GrowthInboundArgs, score: number) {
  const { data: conv } = await db
    .from('conversations')
    .select('assigned_agent_id, csat_requested_at')
    .eq('id', a.conversationId)
    .eq('account_id', a.accountId)
    .maybeSingle()
  await db.from('csat_ratings').insert({
    account_id: a.accountId,
    conversation_id: a.conversationId,
    contact_id: a.contactId,
    agent_id: conv?.assigned_agent_id ?? null,
    score,
  })
  await growthSend(
    db,
    { accountId: a.accountId, conversationId: a.conversationId, contactId: a.contactId, previewText: CSAT_THANKS },
    (c, to) => sendTextMessage({ ...c, to, text: CSAT_THANKS }),
  )
}

/** Finds a pipeline stage by pipeline + stage name (case-insensitive, prefix for stage). */
export async function findStage(
  db: SupabaseClient,
  accountId: string,
  pipelineName: string,
  stagePrefix: string,
): Promise<{ pipelineId: string; stageId: string } | null> {
  const { data } = await db
    .from('pipeline_stages')
    .select('id, name, pipeline_id, pipelines!inner(name, account_id)')
    .eq('pipelines.account_id', accountId)
  const rows = (data ?? []) as unknown as { id: string; name: string; pipeline_id: string; pipelines: { name: string } }[]
  const hit = rows.find(
    (r) =>
      r.pipelines?.name?.toLowerCase() === pipelineName.toLowerCase() &&
      r.name.toLowerCase().startsWith(stagePrefix.toLowerCase()),
  )
  return hit ? { pipelineId: hit.pipeline_id, stageId: hit.id } : null
}

async function saveOrder(db: SupabaseClient, a: GrowthInboundArgs, order: OrderAnswers) {
  // Replace the generic bubble text with a readable summary.
  await db
    .from('messages')
    .update({ content_text: orderSummaryLine(order) })
    .eq('conversation_id', a.conversationId)
    .eq('message_id', a.wamid)

  const target = await findStage(db, a.accountId, 'Tapmetic sales', 'Order details')
  let dealId: string | null = null
  if (target) {
    // Update the contact's open Tapmetic deal if there is one, else create it.
    const { data: open } = await db
      .from('deals')
      .select('id, notes')
      .eq('account_id', a.accountId)
      .eq('contact_id', a.contactId)
      .eq('pipeline_id', target.pipelineId)
      .or('status.is.null,status.eq.open')
      .order('created_at', { ascending: false })
      .limit(1)
    const title = `Tapmetic order · ${order.quantity} × ${order.card_label}`
    const notes = orderNotes(order)
    if (open?.[0]) {
      dealId = open[0].id
      await db
        .from('deals')
        .update({
          stage_id: target.stageId,
          title,
          value: order.total ?? undefined,
          notes: open[0].notes ? `${open[0].notes}\n\n${notes}` : notes,
          conversation_id: a.conversationId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', dealId)
    } else {
      const { data: created } = await db
        .from('deals')
        .insert({
          account_id: a.accountId,
          user_id: a.ownerUserId,
          pipeline_id: target.pipelineId,
          stage_id: target.stageId,
          contact_id: a.contactId,
          conversation_id: a.conversationId,
          title,
          value: order.total ?? 0,
          currency: 'USD',
          notes,
        })
        .select('id')
        .single()
      dealId = created?.id ?? null
    }
  }

  // Fill an empty name/company on the contact from the form.
  const { data: contact } = await db.from('contacts').select('name, company, email').eq('id', a.contactId).maybeSingle()
  const patch: Record<string, string> = {}
  if (!contact?.name && order.full_name) patch.name = order.full_name
  if (!contact?.company && order.company) patch.company = order.company
  if (!contact?.email && order.email) patch.email = order.email
  if (Object.keys(patch).length) await db.from('contacts').update(patch).eq('id', a.contactId)

  // Tag "Card order" (same tag the sales menu uses) without re-firing automations.
  const { data: tag } = await db.from('tags').select('id').eq('account_id', a.accountId).ilike('name', 'card order').limit(1)
  if (tag?.[0]) {
    await db.from('contact_tags').upsert(
      { contact_id: a.contactId, tag_id: tag[0].id },
      { onConflict: 'contact_id,tag_id', ignoreDuplicates: true },
    )
  }

  await db.from('order_submissions').upsert(
    {
      account_id: a.accountId,
      contact_id: a.contactId,
      conversation_id: a.conversationId,
      deal_id: dealId,
      whatsapp_message_id: a.wamid,
      answers: order,
    },
    { onConflict: 'whatsapp_message_id', ignoreDuplicates: true },
  )

  const reply = `Thank you${order.full_name ? `, ${order.full_name.split(' ')[0]}` : ''}! We received your order for ${order.quantity} × ${order.card_label}${order.total != null ? ` (total $${order.total})` : ''}. We'll send you the design proof and payment details shortly.`
  await growthSend(
    db,
    { accountId: a.accountId, conversationId: a.conversationId, contactId: a.contactId, previewText: reply },
    (c, to) => sendTextMessage({ ...c, to, text: reply }),
  )
}

async function autoAssign(db: SupabaseClient, a: GrowthInboundArgs, s: GrowthSettings) {
  if (!s.auto_assign_enabled) return
  const { data: conv } = await db
    .from('conversations')
    .select('assigned_agent_id')
    .eq('id', a.conversationId)
    .eq('account_id', a.accountId)
    .maybeSingle()
  if (!conv || conv.assigned_agent_id) return

  const [{ data: members }, { data: presence }, { data: open }, { data: tagRows }] = await Promise.all([
    db.from('profiles').select('user_id, account_role').eq('account_id', a.accountId),
    db.from('member_presence').select('user_id, status, last_seen_at').eq('account_id', a.accountId),
    db
      .from('conversations')
      .select('assigned_agent_id')
      .eq('account_id', a.accountId)
      .eq('status', 'open')
      .not('assigned_agent_id', 'is', null),
    db.from('contact_tags').select('tags(name)').eq('contact_id', a.contactId),
  ])
  const fresh = Date.now() - 5 * 60 * 1000
  const online = new Set(
    (presence ?? [])
      .filter((p) => p.status === 'online' && new Date(p.last_seen_at).getTime() > fresh)
      .map((p) => p.user_id),
  )
  const counts = new Map<string, number>()
  for (const c of open ?? []) counts.set(c.assigned_agent_id, (counts.get(c.assigned_agent_id) ?? 0) + 1)
  const candidates: AssignCandidate[] = (members ?? []).map((m) => ({
    userId: m.user_id,
    role: String(m.account_role),
    online: online.has(m.user_id),
    openAssigned: counts.get(m.user_id) ?? 0,
  }))
  const tags = ((tagRows ?? []) as unknown as { tags: { name: string } | null }[])
    .map((r) => r.tags)
    .filter((t): t is { name: string } => !!t)
  const assignee = pickAssignee(candidates, {
    brand: brandOf(tags),
    tapmeticTo: s.assign_tapmetic_to,
    guardifyTo: s.assign_guardify_to,
  })
  if (!assignee) return
  // Only if still unassigned (another worker may have won the race).
  await db
    .from('conversations')
    .update({ assigned_agent_id: assignee })
    .eq('id', a.conversationId)
    .is('assigned_agent_id', null)
}

/** Sends the rating question (3 buttons) and marks the chat as asked. */
export async function requestRating(
  db: SupabaseClient,
  args: { accountId: string; conversationId: string; contactId: string; question?: string | null },
) {
  const { CSAT_BUTTONS, DEFAULT_CSAT_QUESTION } = await import('./csat')
  const question = args.question?.trim() || DEFAULT_CSAT_QUESTION
  await growthSend(
    db,
    { ...args, previewText: `⭐ ${question}` },
    (c, to) => sendInteractiveButtons({ ...c, to, bodyText: question, buttons: CSAT_BUTTONS.map((b) => ({ ...b })) }),
  )
  await db
    .from('conversations')
    .update({ csat_requested_at: new Date().toISOString() })
    .eq('id', args.conversationId)
    .eq('account_id', args.accountId)
}
