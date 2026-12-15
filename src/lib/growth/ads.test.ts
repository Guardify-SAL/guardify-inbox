import { describe, expect, it } from 'vitest'
import { adPerformance } from './ads'

describe('adPerformance', () => {
  it('groups leads by ad and counts buyers and revenue', () => {
    const rows = adPerformance([
      { id: '1', referral_source: { source_id: 'ad1', headline: 'Gold card promo', source_url: 'https://fb.me/x' }, deals: [{ value: 70, pipeline_stages: { name: 'Paid – in production' } }] },
      { id: '2', referral_source: { source_id: 'ad1', headline: 'Gold card promo' }, deals: [{ value: 60, pipeline_stages: { name: 'Interested' } }] },
      { id: '3', referral_source: { source_id: 'ad2', source_type: 'ad' }, deals: [] },
      { id: '4', referral_source: null },
    ])
    expect(rows).toEqual([
      { key: 'ad1', label: 'Gold card promo', url: 'https://fb.me/x', leads: 2, buyers: 1, revenue: 70 },
      { key: 'ad2', label: 'Ad ad2', url: null, leads: 1, buyers: 0, revenue: 0 },
    ])
  })
})
