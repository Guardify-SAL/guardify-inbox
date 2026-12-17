import { cleanText, isOneOf } from './support'

export const ANNOUNCEMENT_STYLES = ['info', 'warning', 'success'] as const
export const ANNOUNCEMENT_AUDIENCES = ['all', 'trial', 'paying'] as const

/** Validate an announcement body. Returns the row or an error message. */
export function parseAnnouncement(body: Record<string, unknown>, partial: boolean): Record<string, unknown> | string {
  const row: Record<string, unknown> = {}
  if (body.title !== undefined || !partial) {
    const title = cleanText(body.title, 120)
    if (!title) return 'Title is required'
    row.title = title
  }
  if (body.body !== undefined) row.body = cleanText(body.body, 1000)
  if (body.style !== undefined) {
    if (!isOneOf(ANNOUNCEMENT_STYLES, body.style)) return 'Invalid style'
    row.style = body.style
  }
  if (body.audience !== undefined) {
    if (!isOneOf(ANNOUNCEMENT_AUDIENCES, body.audience)) return 'Invalid audience'
    row.audience = body.audience
  }
  for (const k of ['starts_at', 'ends_at'] as const) {
    if (body[k] === null && k === 'ends_at') row[k] = null
    else if (typeof body[k] === 'string' && body[k]) {
      const d = new Date(body[k] as string)
      if (Number.isNaN(d.getTime())) return `Invalid ${k.replace('_', ' ')}`
      row[k] = d.toISOString()
    }
  }
  if (typeof row.ends_at === 'string' && typeof row.starts_at === 'string' && row.ends_at <= row.starts_at) {
    return 'The end must be after the start'
  }
  if (typeof body.published === 'boolean') row.published = body.published
  return row
}

