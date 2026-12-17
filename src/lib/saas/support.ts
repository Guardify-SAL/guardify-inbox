/** Shared validation for support tickets (client and Guardify staff). */

export const TICKET_CATEGORIES = ['billing', 'setup', 'whatsapp', 'bug', 'feature', 'question'] as const
export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export const TICKET_STATUSES = ['open', 'pending', 'solved', 'closed'] as const

export type TicketCategory = (typeof TICKET_CATEGORIES)[number]
export type TicketPriority = (typeof TICKET_PRIORITIES)[number]
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isOneOf<T extends readonly string[]>(list: T, v: unknown): v is T[number] {
  return typeof v === 'string' && (list as readonly string[]).includes(v)
}

/** Trim, drop control characters (keep newlines and tabs), cap the length. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
}

/**
 * Reply target in hours, counted from the last client message on an open
 * ticket. Returns the minutes left (negative = past target).
 */
export function minutesToTarget(lastClientMessageAt: string, replyHours: number, now = new Date()): number {
  const due = new Date(lastClientMessageAt).getTime() + replyHours * 3_600_000
  return Math.round((due - now.getTime()) / 60_000)
}
