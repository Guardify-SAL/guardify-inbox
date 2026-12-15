/**
 * WhatsApp message costs, read from Meta's Pricing Analytics API
 * (GET /{WABA_ID}?fields=pricing_analytics...). Meta bills per
 * delivered message by category (marketing, utility, authentication,
 * service); costs come back in the WABA's own billing currency.
 *
 * Read-only: nothing here writes to the database.
 */

export const PRICING_CATEGORIES = [
  'MARKETING',
  'MARKETING_LITE',
  'UTILITY',
  'AUTHENTICATION',
  'AUTHENTICATION_INTERNATIONAL',
  'SERVICE',
  'REFERRAL_CONVERSION',
] as const

export type PricingCategory = (typeof PRICING_CATEGORIES)[number]

/** One row of `pricing_analytics.data[].data_points[]`. */
export interface PricingDataPoint {
  start: number
  end: number
  country?: string
  pricing_type?: string
  pricing_category?: string
  volume?: number
  cost?: number
}

export interface CategoryTotals {
  category: string
  paidVolume: number
  freeVolume: number
  cost: number
}

export interface CostSummary {
  currency: string
  days: number
  totalCost: number
  paidMessages: number
  freeMessages: number
  /** Average cost of a billed message in the period, or null if none were billed. */
  costPerPaidMessage: number | null
  byCategory: CategoryTotals[]
  /** One entry per day in the period (UTC dates), oldest first. */
  daily: { date: string; cost: number; paid: number; free: number }[]
  /** Observed price per billed message by category, from the longer lookback. */
  rates: Partial<Record<TemplateRateCategory, RateInfo>>
}

export type TemplateRateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE'

export interface RateInfo {
  rate: number
  /** "actual" = averaged from what Meta billed this account; "published" = fallback list price. */
  source: 'actual' | 'published'
}

/**
 * Fallback list prices (USD per delivered message) for Meta's "Rest of
 * Middle East" market, which includes Lebanon, from the rate card
 * effective 1 October 2026. Only used for estimates when this account
 * has no billed messages of that category yet; real charges always
 * come from Meta's Pricing Analytics. Meta revises rates quarterly.
 */
export const PUBLISHED_RATES_USD: Record<TemplateRateCategory, number> = {
  MARKETING: 0.04508,
  UTILITY: 0.01047,
  AUTHENTICATION: 0.01047,
  SERVICE: 0.0091,
}

const DAY = 86_400

/** Flattens Meta's response into data points, tolerating missing pieces. */
export function readPricingPoints(body: unknown): PricingDataPoint[] {
  const analytics = (body as { pricing_analytics?: { data?: { data_points?: unknown[] }[] } } | null)
    ?.pricing_analytics
  const out: PricingDataPoint[] = []
  for (const block of analytics?.data ?? []) {
    for (const raw of block?.data_points ?? []) {
      if (!raw || typeof raw !== 'object') continue
      const p = raw as Record<string, unknown>
      if (typeof p.start !== 'number') continue
      out.push({
        start: p.start,
        end: typeof p.end === 'number' ? p.end : p.start + DAY,
        country: typeof p.country === 'string' ? p.country : undefined,
        pricing_type: typeof p.pricing_type === 'string' ? p.pricing_type : undefined,
        pricing_category: typeof p.pricing_category === 'string' ? p.pricing_category : undefined,
        volume: typeof p.volume === 'number' ? p.volume : 0,
        cost: typeof p.cost === 'number' ? p.cost : 0,
      })
    }
  }
  return out
}

const isFree = (p: PricingDataPoint) => p.pricing_type != null && p.pricing_type !== 'REGULAR'

/** Maps Meta's billing categories onto the four the app prices templates with. */
export function rateCategoryOf(category: string | undefined): TemplateRateCategory | null {
  switch ((category ?? '').toUpperCase()) {
    case 'MARKETING':
    case 'MARKETING_LITE':
    case 'MARKETING_LITE_DYNAMIC':
      return 'MARKETING'
    case 'UTILITY':
      return 'UTILITY'
    case 'AUTHENTICATION':
    case 'AUTHENTICATION_INTERNATIONAL':
      return 'AUTHENTICATION'
    case 'SERVICE':
      return 'SERVICE'
    default:
      return null
  }
}

const round = (n: number) => Math.round(n * 1e6) / 1e6
const isoDay = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10)

/**
 * Summarises the last `days` days (ending at `nowUnix`) and derives
 * per-category rates from every billed point supplied (the lookback).
 */
export function summarizeCosts(
  points: PricingDataPoint[],
  opts: { days: number; nowUnix: number; currency: string },
): CostSummary {
  const { days, nowUnix, currency } = opts
  const from = nowUnix - days * DAY
  const inPeriod = points.filter((p) => p.start >= from - 1 && p.start < nowUnix)

  const cats = new Map<string, CategoryTotals>()
  let totalCost = 0
  let paid = 0
  let free = 0
  const daily = new Map<string, { cost: number; paid: number; free: number }>()
  for (let i = days - 1; i >= 0; i--) {
    daily.set(isoDay(nowUnix - i * DAY), { cost: 0, paid: 0, free: 0 })
  }

  for (const p of inPeriod) {
    const key = (p.pricing_category ?? 'OTHER').toUpperCase()
    const c = cats.get(key) ?? { category: key, paidVolume: 0, freeVolume: 0, cost: 0 }
    const vol = p.volume ?? 0
    const cost = p.cost ?? 0
    if (isFree(p)) {
      c.freeVolume += vol
      free += vol
    } else {
      c.paidVolume += vol
      paid += vol
    }
    c.cost += cost
    totalCost += cost
    cats.set(key, c)
    const d = daily.get(isoDay(p.start))
    if (d) {
      d.cost += cost
      if (isFree(p)) d.free += vol
      else d.paid += vol
    }
  }

  const rateAcc = new Map<TemplateRateCategory, { cost: number; volume: number }>()
  for (const p of points) {
    if (isFree(p) || !(p.volume && p.volume > 0) || !(p.cost && p.cost > 0)) continue
    const rc = rateCategoryOf(p.pricing_category)
    if (!rc) continue
    const acc = rateAcc.get(rc) ?? { cost: 0, volume: 0 }
    acc.cost += p.cost
    acc.volume += p.volume
    rateAcc.set(rc, acc)
  }
  const rates: CostSummary['rates'] = {}
  for (const [k, v] of rateAcc) rates[k] = { rate: round(v.cost / v.volume), source: 'actual' }
  // Published fallback only makes sense when the account is billed in USD.
  if (currency.toUpperCase() === 'USD') {
    for (const k of Object.keys(PUBLISHED_RATES_USD) as TemplateRateCategory[]) {
      if (!rates[k]) rates[k] = { rate: PUBLISHED_RATES_USD[k], source: 'published' }
    }
  }

  return {
    currency,
    days,
    totalCost: round(totalCost),
    paidMessages: paid,
    freeMessages: free,
    costPerPaidMessage: paid > 0 ? round(totalCost / paid) : null,
    byCategory: [...cats.values()]
      .map((c) => ({ ...c, cost: round(c.cost) }))
      .sort((a, b) => b.cost - a.cost || b.paidVolume + b.freeVolume - (a.paidVolume + a.freeVolume)),
    daily: [...daily.entries()].map(([date, v]) => ({ date, cost: round(v.cost), paid: v.paid, free: v.free })),
    rates,
  }
}

/** Estimated cost of sending one template to `recipients` people. */
export function estimateTemplateCost(
  recipients: number,
  templateCategory: string | null | undefined,
  rates: CostSummary['rates'],
): { cost: number; rate: RateInfo } | null {
  const rc = rateCategoryOf(templateCategory ?? undefined)
  const rate = rc ? rates[rc] : undefined
  if (!rate || recipients <= 0) return null
  return { cost: round(recipients * rate.rate), rate }
}
