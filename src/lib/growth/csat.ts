/** Customer rating after a chat is resolved: three reply buttons, ids csat:<score>. */

export const CSAT_PREFIX = 'csat:'

export const CSAT_BUTTONS = [
  { id: 'csat:5', title: '😀 Great' },
  { id: 'csat:3', title: '🙂 OK' },
  { id: 'csat:1', title: '🙁 Not good' },
] as const

export const DEFAULT_CSAT_QUESTION = 'Thanks for chatting with us! How was our help today?'
export const CSAT_THANKS = 'Thank you for your feedback 🙏'

/** 1–5 from a tapped reply id, or null if the tap isn't a rating. */
export function parseCsatReply(replyId: string | null | undefined): number | null {
  if (!replyId || !replyId.startsWith(CSAT_PREFIX)) return null
  const n = Number(replyId.slice(CSAT_PREFIX.length))
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}

/** Average and share of good ratings (4–5). */
export function csatStats(scores: number[]): { count: number; average: number | null; goodShare: number | null } {
  if (scores.length === 0) return { count: 0, average: null, goodShare: null }
  const sum = scores.reduce((a, b) => a + b, 0)
  return {
    count: scores.length,
    average: Math.round((sum / scores.length) * 10) / 10,
    goodShare: Math.round((scores.filter((s) => s >= 4).length / scores.length) * 100),
  }
}
