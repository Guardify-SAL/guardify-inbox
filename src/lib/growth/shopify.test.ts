import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { normalizePhone, shopifyEventKind, shopifyOrderInfo, shopifyPhone, verifyShopifyHmac } from './shopify'

describe('verifyShopifyHmac', () => {
  const body = '{"id":1}'
  const sig = createHmac('sha256', 'shh').update(body).digest('base64')
  it('accepts the right signature only', () => {
    expect(verifyShopifyHmac(body, sig, 'shh')).toBe(true)
    expect(verifyShopifyHmac(body, sig, 'other')).toBe(false)
    expect(verifyShopifyHmac(body + ' ', sig, 'shh')).toBe(false)
    expect(verifyShopifyHmac(body, null, 'shh')).toBe(false)
    expect(verifyShopifyHmac(body, 'garbage', 'shh')).toBe(false)
  })
})

describe('shopify helpers', () => {
  it('maps topics', () => {
    expect(shopifyEventKind('orders/create')).toBe('order_received')
    expect(shopifyEventKind('fulfillments/create')).toBe('order_shipped')
    expect(shopifyEventKind('orders/updated')).toBeNull()
  })
  it('normalises Lebanese and international phones', () => {
    expect(normalizePhone('03 123 456')).toBe('+9613123456')
    expect(normalizePhone('71-222-333')).toBe('+96171222333')
    expect(normalizePhone('00961 3 123456')).toBe('+9613123456')
    expect(normalizePhone('+1 (415) 555-0123')).toBe('+14155550123')
    expect(normalizePhone('abc')).toBeNull()
  })
  it('finds the phone and order info', () => {
    const order = {
      name: '#1001',
      phone: null,
      customer: { first_name: 'Lea', phone: null },
      shipping_address: { phone: '76 111 222' },
      line_items: [{ title: 'Metal Gold Card' }, { title: 'Stand' }],
    }
    expect(shopifyPhone(order)).toBe('+96176111222')
    expect(shopifyOrderInfo(order)).toEqual({ firstName: 'Lea', itemLabel: 'Metal Gold Card (+1 more)', orderName: '#1001' })
  })
})
