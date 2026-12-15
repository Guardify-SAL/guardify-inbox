import { describe, expect, it, vi } from 'vitest'
import { parseStatusPricing, recordMessageCharge, summarizeCharges } from './message-charges'

describe('parseStatusPricing', () => {
  it('reads per-message pricing', () => {
    expect(parseStatusPricing({ billable: true, pricing_model: 'PMP', category: 'marketing', type: 'regular' })).toEqual({
      pricing_category: 'marketing',
      pricing_type: 'regular',
      billable: true,
      cost_amount: null,
      cost_currency: null,
    })
  })
  it('treats free types as not billable even if billable is missing', () => {
    expect(parseStatusPricing({ category: 'service', type: 'free_customer_service' })?.billable).toBe(false)
  })
  it('keeps an amount when Meta sends one', () => {
    expect(parseStatusPricing({ category: 'marketing_lite', type: 'regular', cost: { amount: 0.0234, currency: 'usd' } })).toMatchObject({
      cost_amount: 0.0234,
      cost_currency: 'USD',
    })
  })
  it('ignores junk', () => {
    expect(parseStatusPricing(null)).toBeNull()
    expect(parseStatusPricing({})).toBeNull()
    expect(parseStatusPricing([1])).toBeNull()
  })
})

describe('summarizeCharges', () => {
  const rates = { MARKETING: { rate: 0.045 }, UTILITY: { rate: 0.01 } }
  it('prices billed messages and counts free ones', () => {
    const s = summarizeCharges(
      [
        { pricing_category: 'marketing', pricing_type: 'regular', billable: true, cost_amount: null },
        { pricing_category: 'marketing', pricing_type: 'regular', billable: true, cost_amount: null },
        { pricing_category: 'utility', pricing_type: 'regular', billable: true, cost_amount: null },
        { pricing_category: 'service', pricing_type: 'free_customer_service', billable: false, cost_amount: null },
        { pricing_category: 'marketing_lite', pricing_type: 'regular', billable: true, cost_amount: 0.02 },
      ],
      rates,
    )
    expect(s).toEqual({ paid: 4, free: 1, cost: 0.12, complete: true })
  })
  it('flags missing rates', () => {
    expect(summarizeCharges([{ pricing_category: 'authentication', pricing_type: 'regular', billable: true, cost_amount: null }], rates).complete).toBe(false)
  })
})

describe('recordMessageCharge', () => {
  function fakeDb(upsertError: unknown = null) {
    const upsert = vi.fn(async () => ({ error: upsertError }))
    const chain = (data: unknown[]) => {
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.eq = () => q
      q.limit = async () => ({ data })
      return q
    }
    const db = {
      from: vi.fn((table: string) =>
        table === 'messages'
          ? chain([{ conversation_id: 'conv-1' }])
          : table === 'broadcast_recipients'
            ? chain([])
            : { upsert },
      ),
    }
    return { db, upsert }
  }
  it('links the charge to its conversation and upserts by message id', async () => {
    const { db, upsert } = fakeDb()
    const ok = await recordMessageCharge(db as never, { accountId: 'acc', wamid: 'wamid.1', pricing: { category: 'utility', type: 'regular' } })
    expect(ok).toBe(true)
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp_message_id: 'wamid.1', account_id: 'acc', conversation_id: 'conv-1', broadcast_id: null, billable: true }),
      { onConflict: 'whatsapp_message_id' },
    )
  })
  it('never throws when the table is missing', async () => {
    const { db } = fakeDb({ message: 'relation "message_charges" does not exist' })
    await expect(recordMessageCharge(db as never, { accountId: 'a', wamid: 'w', pricing: { category: 'service', type: 'regular' } })).resolves.toBe(false)
  })
})
