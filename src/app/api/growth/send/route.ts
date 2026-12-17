import { assertCanUse } from '@/lib/saas/entitlements'
import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { requestRating } from '@/lib/growth/inbound'
import { ORDER_FLOW_FIRST_SCREEN } from '@/lib/growth/order-form'
import { growthSend, withinServiceWindow } from '@/lib/growth/send'
import { loadGrowthSettings } from '@/lib/growth/settings'
import { sendCatalogMessage, sendFlowMessage } from '@/lib/whatsapp/meta-api'
import { readMetaErrorMessage } from '@/lib/growth/errors'

type Kind = 'order_form' | 'catalog' | 'rating'
const KINDS = new Set<Kind>(['order_form', 'catalog', 'rating'])

/**
 * POST /api/growth/send { conversation_id, kind }
 * Sends the order form, the catalog or the rating question into a chat.
 * Agents and above. These are free-form messages, so the customer must
 * have written in the last 24 hours (WhatsApp's rule).
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('agent')
    await assertCanUse(accountId)
    const body = (await req.json().catch(() => null)) as { conversation_id?: unknown; kind?: unknown } | null
    const conversationId = typeof body?.conversation_id === 'string' ? body.conversation_id : null
    const kind = typeof body?.kind === 'string' && KINDS.has(body.kind as Kind) ? (body.kind as Kind) : null
    if (!conversationId || !kind) return NextResponse.json({ error: 'conversation_id and kind are required' }, { status: 400 })

    // RLS-scoped read proves the caller can see this chat.
    const { data: conv } = await supabase
      .from('conversations')
      .select('id, contact_id, last_inbound_at, account_id')
      .eq('id', conversationId)
      .eq('account_id', accountId)
      .maybeSingle()
    if (!conv) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    if (!withinServiceWindow(conv.last_inbound_at)) {
      return NextResponse.json(
        { error: 'The customer has not written in the last 24 hours. Send an approved template instead.', code: 'window_closed' },
        { status: 409 },
      )
    }

    const db = supabaseAdmin()
    const settings = await loadGrowthSettings(db, accountId)
    const target = { accountId, conversationId, contactId: conv.contact_id as string }

    try {
      if (kind === 'rating') {
        await requestRating(db, { ...target, question: settings.csat_question })
      } else if (kind === 'order_form') {
        if (!settings.order_flow_id) {
          return NextResponse.json({ error: 'Set up the order form in Settings › Growth first.', code: 'not_setup' }, { status: 409 })
        }
        await growthSend(db, { ...target, previewText: '📝 Sent the Tapmetic order form' }, (c, to) =>
          sendFlowMessage({
            ...c,
            to,
            flowId: settings.order_flow_id!,
            flowToken: `order:${conversationId}`,
            headerText: 'Tapmetic order',
            bodyText: 'Fill in your card details and choose your card — it takes about a minute.',
            footerText: 'Guardify SAL · Tapmetic',
            ctaText: 'Order my card',
            screen: ORDER_FLOW_FIRST_SCREEN,
          }),
        )
      } else {
        if (!settings.catalog_enabled) {
          return NextResponse.json({ error: 'Turn on the catalog in Settings › Growth first.', code: 'not_setup' }, { status: 409 })
        }
        await growthSend(db, { ...target, previewText: '🛍️ Sent the Tapmetic catalog' }, (c, to) =>
          sendCatalogMessage({
            ...c,
            to,
            bodyText: 'Browse our Tapmetic NFC cards and pick your favourite 👇',
            footerText: 'Tapmetic by Guardify',
            thumbnailRetailerId: settings.catalog_thumbnail_retailer_id,
          }),
        )
      }
    } catch (err) {
      return NextResponse.json({ error: readMetaErrorMessage(err) }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
