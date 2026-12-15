import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPricingAnalytics } from './meta-api'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getPricingAnalytics', () => {
  it('asks the WABA for currency and daily pricing analytics by category and type', async () => {
    const fetchMock = vi.fn(async () => json({ id: 'waba', currency: 'USD', pricing_analytics: { data: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await getPricingAnalytics({ wabaId: 'waba', accessToken: 'tok', start: 100, end: 200.7 })
    expect(res.currency).toBe('USD')
    const url = decodeURIComponent(String((fetchMock.mock.calls[0] as unknown[])[0]))
    expect(url).toContain('/waba?fields=currency,pricing_analytics.start(100).end(200).granularity(DAILY)')
    expect(url).toContain('dimensions(["PRICING_CATEGORY","PRICING_TYPE"])')
  })

  it('throws on Meta errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'nope', code: 100 } }, 400)))
    await expect(getPricingAnalytics({ wabaId: 'w', accessToken: 't', start: 0, end: 1 })).rejects.toThrow()
  })
})
