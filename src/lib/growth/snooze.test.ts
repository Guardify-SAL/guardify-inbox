import { describe, expect, it } from 'vitest'
import { snoozeUntil } from './snooze'

describe('snoozeUntil', () => {
  const tue = new Date(2026, 11, 15, 14, 30) // Tuesday 15 Dec 2026, 14:30 local
  it('adds hours', () => {
    expect(snoozeUntil('1h', tue).getTime() - tue.getTime()).toBe(3600e3)
    expect(snoozeUntil('3h', tue).getTime() - tue.getTime()).toBe(3 * 3600e3)
  })
  it('goes to 09:00 tomorrow and next Monday', () => {
    expect(snoozeUntil('tomorrow', tue)).toEqual(new Date(2026, 11, 16, 9))
    expect(snoozeUntil('monday', tue)).toEqual(new Date(2026, 11, 21, 9))
    const monday = new Date(2026, 11, 21, 8)
    expect(snoozeUntil('monday', monday)).toEqual(new Date(2026, 11, 28, 9))
  })
})
