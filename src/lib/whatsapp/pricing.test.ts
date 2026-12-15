import { describe, expect, it } from 'vitest'
import {
  estimateTemplateCost,
  PUBLISHED_RATES_USD,
  rateCategoryOf,
  readPricingPoints,
  summarizeCosts,
} from './pricing'

const NOW = Date.UTC(2026, 11, 15) / 1000 // 15 Dec 2026 00:00 UTC
const DAY = 86_400
const at = (daysAgo: number) => NOW - daysAgo * DAY

const body = {
  pricing_analytics: {
    data: [
      {
        data_points: [
          { start: at(1), end: at(0), country: 'LB', pricing_type: 'REGULAR', pricing_category: 'MARKETING', volume: 100, cost: 4.5 },
          { start: at(2), end: at(1), country: 'LB', pricing_type: 'REGULAR', pricing_category: 'UTILITY', volume: 10, cost: 0.1 },
          { start: at(2), end: at(1), country: 'LB', pricing_type: 'FREE_CUSTOMER_SERVICE', pricing_category: 'SERVICE', volume: 40, cost: 0 },
          { start: at(40), end: at(39), country: 'LB', pricing_type: 'REGULAR', pricing_category: 'MARKETING', volume: 100, cost: 5.5 },
          { bogus: true },
        ],
      },
    ],
  },
}

describe('readPricingPoints', () => {
  it('flattens data points and skips malformed rows', () => {
    expect(readPricingPoints(body)).toHaveLength(4)
    expect(readPricingPoints(null)).toEqual([])
    expect(readPricingPoints({ pricing_analytics: {} })).toEqual([])
  })
})

describe('summarizeCosts', () => {
  const points = readPricingPoints(body)

  it('totals only the requested period', () => {
    const s = summarizeCosts(points, { days: 7, nowUnix: NOW, currency: 'USD' })
    expect(s.totalCost).toBe(4.6)
    expect(s.paidMessages).toBe(110)
    expect(s.freeMessages).toBe(40)
    expect(s.costPerPaidMessage).toBeCloseTo(4.6 / 110, 6)
    expect(s.daily).toHaveLength(7)
    expect(s.daily.reduce((a, d) => a + d.cost, 0)).toBeCloseTo(4.6, 6)
    expect(s.byCategory[0]).toMatchObject({ category: 'MARKETING', paidVolume: 100, cost: 4.5 })
  })

  it('derives rates from everything billed, falling back to published USD rates', () => {
    const s = summarizeCosts(points, { days: 7, nowUnix: NOW, currency: 'USD' })
    expect(s.rates.MARKETING).toEqual({ rate: 0.05, source: 'actual' }) // (4.5 + 5.5) / 200
    expect(s.rates.UTILITY).toEqual({ rate: 0.01, source: 'actual' })
    expect(s.rates.AUTHENTICATION).toEqual({ rate: PUBLISHED_RATES_USD.AUTHENTICATION, source: 'published' })
  })

  it('does not invent rates for non-USD accounts', () => {
    const s = summarizeCosts([], { days: 7, nowUnix: NOW, currency: 'EUR' })
    expect(s.rates).toEqual({})
    expect(s.costPerPaidMessage).toBeNull()
  })
})

describe('estimateTemplateCost', () => {
  it('multiplies recipients by the category rate', () => {
    const rates = { MARKETING: { rate: 0.05, source: 'actual' as const } }
    expect(estimateTemplateCost(120, 'Marketing', rates)).toEqual({ cost: 6, rate: rates.MARKETING })
    expect(estimateTemplateCost(0, 'Marketing', rates)).toBeNull()
    expect(estimateTemplateCost(10, 'Utility', rates)).toBeNull()
  })

  it('maps Meta categories', () => {
    expect(rateCategoryOf('marketing_lite')).toBe('MARKETING')
    expect(rateCategoryOf('AUTHENTICATION_INTERNATIONAL')).toBe('AUTHENTICATION')
    expect(rateCategoryOf('REFERRAL_CONVERSION')).toBeNull()
  })
})
