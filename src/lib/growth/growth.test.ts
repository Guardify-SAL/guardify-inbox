import { describe, expect, it } from 'vitest'
import { pickAssignee } from './assign'
import { csatStats, parseCsatReply } from './csat'
import { nfmResponseJson } from './inbound'
import { buildOrderFlowJson, CARD_OPTIONS, orderNotes, orderSummaryLine, parseOrderResponse } from './order-form'
import { pushBody } from './push'
import { withinServiceWindow } from './send'
import { defaultGrowthSettings, publicGrowthSettings } from './settings'

describe('order form', () => {
  it('builds a two-screen navigate-only flow that completes with every answer', () => {
    const flow = buildOrderFlowJson()
    expect(flow.version).toBe('7.1')
    expect(flow.screens.map((s) => s.id)).toEqual(['CARD_DETAILS', 'CARD_TYPE'])
    const last = flow.screens[1] as { terminal?: boolean; layout: { children: { type: string; 'on-click-action'?: { name: string; payload: Record<string, string> } }[] } }
    expect(last.terminal).toBe(true)
    const footer = last.layout.children.find((c) => c.type === 'Footer')!
    expect(footer['on-click-action']!.name).toBe('complete')
    expect(Object.keys(footer['on-click-action']!.payload)).toEqual(
      expect.arrayContaining(['full_name', 'card_type', 'quantity', 'notes']),
    )
    // Every field passed from screen 1 is declared (with an example) on screen 2.
    const first = flow.screens[0] as { layout: { children: { type: string; 'on-click-action'?: { payload: Record<string, string> } }[] } }
    const passed = Object.keys(first.layout.children.find((c) => c.type === 'Footer')!['on-click-action']!.payload)
    const declared = (flow.screens[1] as { data: Record<string, { __example__: string }> }).data
    for (const k of passed) expect(declared[k]?.__example__).toBeTruthy()
  })

  it('parses answers and prices the order', () => {
    const a = parseOrderResponse(
      JSON.stringify({ flow_token: 't', full_name: ' Rami Haddad ', job_title: 'CEO', card_type: 'metal_gold', quantity: '3', notes: 'logo by email' }),
    )!
    expect(a).toMatchObject({ full_name: 'Rami Haddad', card_label: 'Metal · gold', unit_price: 70, quantity: 3, total: 210 })
    expect(orderSummaryLine(a)).toBe('📝 Order form: 3 × Metal · gold · $210 — Rami Haddad, CEO')
    expect(orderNotes(a)).toContain('Notes: logo by email')
  })

  it('clamps quantity and rejects foreign forms', () => {
    expect(parseOrderResponse({ full_name: 'X', card_type: 'pvc', quantity: 'abc' })!.quantity).toBe(1)
    expect(parseOrderResponse({ flow_token: 'x' })).toBeNull()
    expect(parseOrderResponse('not json')).toBeNull()
  })

  it('offers each card option once', () => {
    expect(new Set(CARD_OPTIONS.map((o) => o.id)).size).toBe(CARD_OPTIONS.length)
  })
})

describe('nfmResponseJson', () => {
  it('extracts the flow answers', () => {
    expect(nfmResponseJson({ type: 'nfm_reply', nfm_reply: { response_json: '{"a":1}' } })).toBe('{"a":1}')
    expect(nfmResponseJson({ type: 'button_reply' })).toBeNull()
    expect(nfmResponseJson(undefined)).toBeNull()
  })
})

describe('ratings', () => {
  it('reads rating taps only', () => {
    expect(parseCsatReply('csat:5')).toBe(5)
    expect(parseCsatReply('csat:9')).toBeNull()
    expect(parseCsatReply('menu')).toBeNull()
  })
  it('summarises scores', () => {
    expect(csatStats([5, 5, 3, 1])).toEqual({ count: 4, average: 3.5, goodShare: 50 })
    expect(csatStats([]).average).toBeNull()
  })
})

describe('pickAssignee', () => {
  const c = (userId: string, online: boolean, openAssigned: number, role = 'agent') => ({ userId, role, online, openAssigned })
  it('uses the brand owner when set', () => {
    expect(pickAssignee([c('a', true, 0), c('joe', false, 9)], { brand: 'guardify', tapmeticTo: null, guardifyTo: 'joe' })).toBe('joe')
  })
  it('round-robins: online first, then fewest open chats', () => {
    expect(pickAssignee([c('a', false, 0), c('b', true, 4), c('c', true, 2)], { brand: null, tapmeticTo: null, guardifyTo: null })).toBe('c')
  })
  it('never assigns to viewers or departed brand owners', () => {
    expect(pickAssignee([c('v', true, 0, 'viewer'), c('a', false, 1)], { brand: 'tapmetic', tapmeticTo: 'gone', guardifyTo: null })).toBe('a')
    expect(pickAssignee([c('v', true, 0, 'viewer')], { brand: null, tapmeticTo: null, guardifyTo: null })).toBeNull()
  })
})

describe('helpers', () => {
  it('knows the 24-hour window', () => {
    const now = Date.UTC(2026, 11, 15, 12)
    expect(withinServiceWindow(new Date(now - 23 * 3600e3).toISOString(), now)).toBe(true)
    expect(withinServiceWindow(new Date(now - 25 * 3600e3).toISOString(), now)).toBe(false)
    expect(withinServiceWindow(null, now)).toBe(false)
  })
  it('trims push text', () => {
    expect(pushBody('a  b\nc')).toBe('a b c')
    expect(pushBody('x'.repeat(200)).length).toBe(140)
  })
  it('never exposes the Shopify secret', () => {
    const pub = publicGrowthSettings({ ...defaultGrowthSettings('acc'), shopify_webhook_secret: 'enc' })
    expect(pub).not.toHaveProperty('shopify_webhook_secret')
    expect(pub.shopify_has_secret).toBe(true)
  })
})
