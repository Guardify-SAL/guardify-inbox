export type SnoozeOption = '1h' | '3h' | 'tomorrow' | 'monday'

/** When a snooze option ends, in the agent's local time zone. */
export function snoozeUntil(option: SnoozeOption, now: Date = new Date()): Date {
  const d = new Date(now)
  switch (option) {
    case '1h':
      return new Date(now.getTime() + 60 * 60 * 1000)
    case '3h':
      return new Date(now.getTime() + 3 * 60 * 60 * 1000)
    case 'tomorrow':
      d.setDate(d.getDate() + 1)
      d.setHours(9, 0, 0, 0)
      return d
    case 'monday': {
      const days = ((8 - d.getDay()) % 7) || 7
      d.setDate(d.getDate() + days)
      d.setHours(9, 0, 0, 0)
      return d
    }
  }
}
