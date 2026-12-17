import { hasFeature } from '@/lib/saas/entitlements'
import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { loadGrowthSettings } from '@/lib/growth/settings'
import { shopifyEventKind, shopifyOrderInfo, shopifyPhone, verifyShopifyHmac } from '@/lib/growth/shopify'
import { decrypt } from '@/lib/whatsapp/encryption'
import { resolveConversationByPhone } from '@/lib/whatsapp/resolve-conversation'
import { sendMessageToConversation } from '@/lib/whatsapp/send-message'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Shopify webhook (orders/create, orders/fulfilled, fulfillments/create).
 * URL: /api/integrations/shopify/<account id>. Verified with the store's
 * webhook signing secret saved in Settings › Growth. Sends the customer
 * the "order confirmed" or "card shipped" WhatsApp template. Always
 * answers 200 quickly once verified so Shopify doesn't retry forever.
 */
export async function POST(req: Request, { params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params
  if (!UUID.test(accountId)) return NextResponse.json({ error: 'not found' }, { status: 404 })

  const raw = await req.text()
  const db = supabaseAdmin()
  const settings = await loadGrowthSettings(db, accountId)
  // inbox.guardify.cloud: store integrations are an Enterprise feature.
  if (!(await hasFeature(accountId, 'integrations'))) {
    return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  if (!settings.shopify_enabled || !settings.shopify_webhook_secret) {
    return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  let secret = ''
  try {
    secret = decrypt(settings.shopify_webhook_secret)
  } catch {
    return NextResponse.json({ error: 'misconfigured' }, { status: 500 })
  }
  if (!verifyShopifyHmac(raw, req.headers.get('x-shopify-hmac-sha256'), secret)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 })
  }
  const shop = (req.headers.get('x-shopify-shop-domain') ?? '').toLowerCase()
  if (settings.shopify_shop_domain && shop && shop !== settings.shopify_shop_domain.toLowerCase()) {
    return NextResponse.json({ error: 'wrong shop' }, { status: 401 })
  }

  const topic = req.headers.get('x-shopify-topic')
  const kind = shopifyEventKind(topic)
  if (!kind) return NextResponse.json({ ok: true, ignored: topic })

  // Shopify retries and may deliver twice: handle each webhook id once.
  const webhookId = req.headers.get('x-shopify-webhook-id') ?? req.headers.get('x-shopify-event-id')
  if (webhookId) {
    const { error: dupErr } = await db
      .from('shopify_events')
      .insert({ webhook_id: webhookId.slice(0, 200), account_id: accountId, topic: topic ?? '' })
    if (dupErr) return NextResponse.json({ ok: true, duplicate: true })
  }

  let order: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    // fulfillments/create wraps the order id only; the customer is on the fulfillment's destination.
    order = parsed
  } catch {
    return NextResponse.json({ ok: true, ignored: 'bad json' })
  }

  const phone = shopifyPhone(order) ?? shopifyPhone({ phone: (order.destination as Record<string, unknown> | undefined)?.phone })
  if (!phone) return NextResponse.json({ ok: true, skipped: 'no phone on order' })
  const info = shopifyOrderInfo(order)

  try {
    const resolved = await resolveConversationByPhone(db, accountId, phone, info.firstName !== 'there' ? info.firstName : null)
    const template = kind === 'order_received' ? settings.shopify_order_template : settings.shopify_shipped_template
    const params =
      kind === 'order_received' ? [info.firstName, info.itemLabel] : [info.firstName, settings.shopify_delivery_days]
    const { data: tpl } = await db
      .from('message_templates')
      .select('language')
      .eq('account_id', accountId)
      .eq('name', template)
      .limit(1)
    await sendMessageToConversation(db, accountId, {
      conversationId: resolved.conversationId,
      messageType: 'template',
      templateName: template,
      templateLanguage: (tpl?.[0]?.language as string | undefined) ?? 'en',
      templateParams: params,
    })
    return NextResponse.json({ ok: true, sent: template })
  } catch (err) {
    // Logged, but still 200: retrying won't fix a bad phone or a paused template.
    console.error('[shopify] send failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ ok: true, failed: true })
  }
}
