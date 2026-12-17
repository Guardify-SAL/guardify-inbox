import { describe, expect, it } from 'vitest'

import { addMonths, computeAccess, monthlyPrice, nextPeriod, seatLimit, type PlanRow, type SubscriptionRow } from './access'
import { parseAnnouncement } from './announcements'
import { maskIp } from './audit'
import { cleanText, isOneOf, minutesToTarget, TICKET_STATUSES } from './support'
import { assertSameOrigin, PlatformAdminError } from './platform-admin'

const plan: PlanRow = {
  id: 'business',
  name: 'Business',
  tagline: null,
  price_monthly: '79',
  currency: 'USD',
  max_members: 5,
  broadcasts_enabled: true,
  automations_enabled: true,
  flows_enabled: true,
  api_enabled: false,
  integrations_enabled: false,
  features: [],
  sort_order: 20,
  is_public: true,
}

const now = new Date('2026-12-16T12:00:00Z')
const sub = (p: Partial<SubscriptionRow>): SubscriptionRow => ({
  account_id: 'a',
  plan_id: 'business',
  status: 'active',
  trial_ends_at: null,
  current_period_end: '2027-01-16T12:00:00Z',
  ai_addon: false,
  custom_price: null,
  extra_seats: 0,
  ...p,
})

describe('access', () => {
  it('counts extra seats on top of the plan', () => {
    expect(seatLimit(5, 3)).toBe(8)
    expect(seatLimit(null, 3)).toBeNull()
    expect(computeAccess(sub({ extra_seats: 2 }), plan, { graceDays: 5, now }).maxMembers).toBe(7)
  })

  it('prices the month with extra seats, or the custom price', () => {
    expect(monthlyPrice(plan, sub({ extra_seats: 2 }), 9)).toBe(97)
    expect(monthlyPrice(plan, sub({ custom_price: '50', extra_seats: 2 }), 9)).toBe(50)
    expect(monthlyPrice({ price_monthly: null }, sub({}), 9)).toBeNull()
  })

  it('moves from active to grace to read-only', () => {
    const end = '2026-12-14T12:00:00Z'
    expect(computeAccess(sub({ current_period_end: end }), plan, { graceDays: 5, now }).state).toBe('grace')
    const expired = computeAccess(sub({ current_period_end: end }), plan, { graceDays: 1, now })
    expect(expired.state).toBe('expired')
    expect(expired.canUse).toBe(false)
    expect(expired.features.broadcasts).toBe(false)
  })

  it('never grants paid features while suspended', () => {
    const a = computeAccess(sub({ status: 'suspended', ai_addon: true }), plan, { graceDays: 5, now })
    expect(a.canUse).toBe(false)
    expect(a.features.ai).toBe(false)
  })

  it('renews from the current end when paying early', () => {
    const { start, end } = nextPeriod('2027-01-16T12:00:00Z', 1, now)
    expect(start.toISOString()).toBe('2027-01-16T12:00:00.000Z')
    expect(end.toISOString()).toBe('2027-02-16T12:00:00.000Z')
    expect(addMonths(new Date('2027-01-31T00:00:00Z'), 1).toISOString()).toBe('2027-02-28T00:00:00.000Z')
  })
})

describe('support helpers', () => {
  it('strips control characters and caps length', () => {
    expect(cleanText('  hi\u0000 there\n', 100)).toBe('hi there')
    expect(cleanText('a'.repeat(50), 10)).toHaveLength(10)
    expect(cleanText(42, 10)).toBe('')
  })
  it('validates enum values', () => {
    expect(isOneOf(TICKET_STATUSES, 'open')).toBe(true)
    expect(isOneOf(TICKET_STATUSES, 'deleted')).toBe(false)
  })
  it('computes the reply target', () => {
    expect(minutesToTarget('2026-12-16T10:00:00Z', 4, now)).toBe(120)
    expect(minutesToTarget('2026-12-16T07:00:00Z', 4, now)).toBe(-60)
  })
})

describe('announcements', () => {
  it('requires a title and valid enums', () => {
    expect(parseAnnouncement({}, false)).toBe('Title is required')
    expect(parseAnnouncement({ title: 'x', style: 'evil' }, false)).toBe('Invalid style')
    expect(parseAnnouncement({ title: 'x', starts_at: '2026-12-20T10:00:00Z', ends_at: '2026-12-19T10:00:00Z' }, false)).toBe(
      'The end must be after the start',
    )
    expect(parseAnnouncement({ title: ' Hello ', published: true }, false)).toEqual({ title: 'Hello', published: true })
  })
})

describe('audit', () => {
  it('masks IP addresses for display', () => {
    expect(maskIp('185.89.12.34')).toBe('185.89.x.x')
    expect(maskIp('unknown')).toBeNull()
  })
})

describe('assertSameOrigin', () => {
  const req = (method: string, headers: Record<string, string>) => new Request('https://inbox.guardify.cloud/api/x', { method, headers })
  it('allows reads and same-site writes', () => {
    expect(() => assertSameOrigin(req('GET', {}))).not.toThrow()
    expect(() => assertSameOrigin(req('POST', { host: 'inbox.guardify.cloud', origin: 'https://inbox.guardify.cloud' }))).not.toThrow()
  })
  it('refuses cross-site or unlabelled writes', () => {
    expect(() => assertSameOrigin(req('POST', { host: 'inbox.guardify.cloud', origin: 'https://evil.example' }))).toThrow(PlatformAdminError)
    expect(() => assertSameOrigin(req('PATCH', { host: 'inbox.guardify.cloud' }))).toThrow(PlatformAdminError)
    expect(() => assertSameOrigin(req('DELETE', { host: 'inbox.guardify.cloud', origin: 'null' }))).toThrow(PlatformAdminError)
  })
})
