/**
 * Pure plan / trial logic (browser-safe, no I/O). The server loader in
 * entitlements.ts feeds it rows; the billing page and banner reuse it.
 */

export type PlanId = 'starter' | 'business' | 'enterprise' | (string & {})
export type SubscriptionStatus = 'trialing' | 'active' | 'suspended' | 'canceled'

export interface PlanRow {
  id: PlanId
  name: string
  tagline: string | null
  price_monthly: number | string | null
  currency: string
  max_members: number | null
  broadcasts_enabled: boolean
  automations_enabled: boolean
  flows_enabled: boolean
  api_enabled: boolean
  integrations_enabled: boolean
  features: string[]
  sort_order: number
  is_public: boolean
}

export interface SubscriptionRow {
  account_id: string
  plan_id: PlanId
  status: SubscriptionStatus
  trial_ends_at: string | null
  current_period_end: string | null
  ai_addon: boolean
  custom_price: number | string | null
  extra_seats?: number | null
}

/** What the account may do right now. */
export type AccessState =
  | 'trialing' // free trial running
  | 'active' // paid and within the period
  | 'grace' // paid period ended, still working for a few days
  | 'expired' // trial or paid period over: read-only
  | 'suspended' // switched off by Guardify
  | 'canceled'
  | 'unlimited' // SaaS mode off (Guardify's own inbox)

export type Feature = 'broadcasts' | 'automations' | 'flows' | 'api' | 'integrations' | 'ai'

export interface Access {
  state: AccessState
  /** Can send messages, run bots and change things. False = read-only. */
  canUse: boolean
  planId: PlanId | null
  planName: string | null
  /** Whole days left in the trial or paid period (null when not applicable). */
  daysLeft: number | null
  endsAt: string | null
  maxMembers: number | null
  features: Record<Feature, boolean>
}

const DAY = 86_400_000

export const UNLIMITED_ACCESS: Access = {
  state: 'unlimited',
  canUse: true,
  planId: null,
  planName: null,
  daysLeft: null,
  endsAt: null,
  maxMembers: null,
  features: { broadcasts: true, automations: true, flows: true, api: true, integrations: true, ai: true },
}

function daysUntil(iso: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY))
}

export function computeAccess(
  sub: SubscriptionRow | null,
  plan: PlanRow | null,
  opts: { graceDays: number; now?: Date } = { graceDays: 5 },
): Access {
  const now = opts.now ?? new Date()
  const none: Access = {
    state: 'expired',
    canUse: false,
    planId: sub?.plan_id ?? null,
    planName: plan?.name ?? null,
    daysLeft: null,
    endsAt: null,
    maxMembers: plan?.max_members ?? null,
    features: { broadcasts: false, automations: false, flows: false, api: false, integrations: false, ai: false },
  }
  if (!sub || !plan) return none

  let state: AccessState
  let endsAt: string | null = null
  if (sub.status === 'suspended') state = 'suspended'
  else if (sub.status === 'canceled') state = 'canceled'
  else if (sub.status === 'trialing') {
    endsAt = sub.trial_ends_at
    state = endsAt && new Date(endsAt) > now ? 'trialing' : 'expired'
  } else {
    endsAt = sub.current_period_end
    if (!endsAt) state = 'expired'
    else if (new Date(endsAt) > now) state = 'active'
    else if (new Date(endsAt).getTime() + opts.graceDays * DAY > now.getTime()) state = 'grace'
    else state = 'expired'
  }

  const canUse = state === 'trialing' || state === 'active' || state === 'grace'
  return {
    state,
    canUse,
    planId: plan.id,
    planName: plan.name,
    daysLeft: endsAt && (state === 'trialing' || state === 'active') ? daysUntil(endsAt, now) : null,
    endsAt,
    maxMembers: seatLimit(plan.max_members, sub.extra_seats),
    features: {
      broadcasts: canUse && plan.broadcasts_enabled,
      automations: canUse && plan.automations_enabled,
      flows: canUse && plan.flows_enabled,
      api: canUse && plan.api_enabled,
      integrations: canUse && plan.integrations_enabled,
      ai: canUse && sub.ai_addon,
    },
  }
}

/** Plan seats plus purchased extra seats (null = unlimited). */
export function seatLimit(planMax: number | null, extraSeats: number | null | undefined): number | null {
  if (planMax == null) return null
  return planMax + Math.max(0, extraSeats ?? 0)
}

/** Monthly price for a workspace: custom price, or plan price plus extra seats. */
export function monthlyPrice(
  plan: Pick<PlanRow, 'price_monthly'> | null,
  sub: Pick<SubscriptionRow, 'custom_price' | 'extra_seats'> | null,
  extraSeatPrice: number,
): number | null {
  if (sub?.custom_price != null && sub.custom_price !== '') return Number(sub.custom_price)
  if (!plan || plan.price_monthly == null || plan.price_monthly === '') return null
  return Number(plan.price_monthly) + Math.max(0, sub?.extra_seats ?? 0) * extraSeatPrice
}

/** Add whole months to a date (used when recording a payment). */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return d
}

/**
 * Where a new paid period starts: from the current end if it's still in
 * the future (renewing early keeps the remaining days), otherwise now.
 */
export function nextPeriod(currentEnd: string | null, months: number, now = new Date()): { start: Date; end: Date } {
  const start = currentEnd && new Date(currentEnd) > now ? new Date(currentEnd) : now
  return { start, end: addMonths(start, months) }
}

export function formatPrice(price: number | string | null, currency = 'USD'): string | null {
  if (price === null || price === undefined || price === '') return null
  const n = typeof price === 'string' ? Number(price) : price
  if (!Number.isFinite(n)) return null
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)
}
