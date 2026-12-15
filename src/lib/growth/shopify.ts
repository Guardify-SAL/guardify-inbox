import { createHmac, timingSafeEqual } from 'node:crypto'

/** Shopify signs the raw body: base64(HMAC-SHA256(body, secret)) in X-Shopify-Hmac-Sha256. */
export function verifyShopifyHmac(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest()
  let given: Buffer
  try {
    given = Buffer.from(header, 'base64')
  } catch {
    return false
  }
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export type ShopifyEventKind = 'order_received' | 'order_shipped' | null

/** Which customer message a Shopify topic should send. */
export function shopifyEventKind(topic: string | null): ShopifyEventKind {
  switch ((topic ?? '').toLowerCase()) {
    case 'orders/create':
      return 'order_received'
    case 'orders/fulfilled':
    case 'fulfillments/create':
      return 'order_shipped'
    default:
      return null
  }
}

/**
 * Best phone for WhatsApp from a Shopify order, as +E.164.
 * Lebanese local numbers (03 123 456, 71 222 333) get +961.
 */
export function shopifyPhone(order: Record<string, unknown>, defaultCountryCode = '961'): string | null {
  const get = (o: unknown, k: string) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined)
  const candidates = [
    order.phone,
    get(order.customer, 'phone'),
    get(order.shipping_address, 'phone'),
    get(order.billing_address, 'phone'),
    get(get(order.customer, 'default_address'), 'phone'),
  ]
  for (const c of candidates) {
    const p = normalizePhone(typeof c === 'string' ? c : '', defaultCountryCode)
    if (p) return p
  }
  return null
}

export function normalizePhone(raw: string, defaultCountryCode = '961'): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let digits = trimmed.replace(/[^\d+]/g, '')
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`
  if (!digits.startsWith('+')) {
    digits = digits.replace(/^0+/, '')
    if (digits.length >= 6 && digits.length <= 8) digits = `+${defaultCountryCode}${digits}`
    else digits = `+${digits}`
  }
  return /^\+\d{8,15}$/.test(digits) ? digits : null
}

/** First name and a short description of what was ordered. */
export function shopifyOrderInfo(order: Record<string, unknown>): { firstName: string; itemLabel: string; orderName: string } {
  const customer = (order.customer ?? {}) as Record<string, unknown>
  const shipping = (order.shipping_address ?? {}) as Record<string, unknown>
  const first =
    (typeof customer.first_name === 'string' && customer.first_name.trim()) ||
    (typeof shipping.first_name === 'string' && shipping.first_name.trim()) ||
    'there'
  const items = Array.isArray(order.line_items) ? (order.line_items as Record<string, unknown>[]) : []
  const first_item = items[0]
  const title = typeof first_item?.title === 'string' ? first_item.title : 'NFC'
  const extra = items.length > 1 ? ` (+${items.length - 1} more)` : ''
  return {
    firstName: first.slice(0, 60),
    itemLabel: `${title}${extra}`.slice(0, 120),
    orderName: typeof order.name === 'string' ? order.name : '',
  }
}
