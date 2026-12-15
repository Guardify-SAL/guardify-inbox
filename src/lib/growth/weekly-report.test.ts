import { describe, expect, it } from 'vitest'
import { rangeLabel, WEEKLY_REPORT_TEMPLATE, weeklyReportDue, weeklyReportParams } from './weekly-report'
import { validateTemplatePayload } from '@/lib/whatsapp/template-validators'

describe('weekly report', () => {
  // Monday 21 Dec 2026, 08:30 Beirut = 06:30 UTC.
  const monday0830 = new Date(Date.UTC(2026, 11, 21, 6, 30))
  it('is due Monday from 08:00 Beirut, once', () => {
    expect(weeklyReportDue(monday0830, null)).toBe(true)
    expect(weeklyReportDue(new Date(Date.UTC(2026, 11, 21, 5, 30)), null)).toBe(false) // 07:30
    expect(weeklyReportDue(new Date(Date.UTC(2026, 11, 22, 7)), null)).toBe(false) // Tuesday
    expect(weeklyReportDue(monday0830, new Date(Date.UTC(2026, 11, 21, 6, 0)).toISOString())).toBe(false)
    expect(weeklyReportDue(monday0830, new Date(Date.UTC(2026, 11, 14, 6, 0)).toISOString())).toBe(true)
  })
  it('labels the week', () => {
    expect(rangeLabel(monday0830)).toBe('14–20 Dec')
  })
  it('fills all eight template values', () => {
    const p = weeklyReportParams({
      rangeLabel: '14–20 Dec',
      newChats: 47,
      tapmetic: 32,
      guardify: 15,
      paidOrders: 6,
      paidValue: 420,
      currency: 'USD',
      spend: 8.76,
      spendCurrency: 'USD',
      ratingAverage: 4.6,
      ratingCount: 12,
    })
    expect(p).toEqual(['14–20 Dec', '47', '32', '15', '6', '$420', '$8.76', '4.6/5 (12)'])
    expect(p).toHaveLength((WEEKLY_REPORT_TEMPLATE.body_text.match(/\{\{\d+\}\}/g) ?? []).length)
  })
  it('passes the app’s own template validation', () => {
    expect(() => validateTemplatePayload(WEEKLY_REPORT_TEMPLATE)).not.toThrow()
  })
})
