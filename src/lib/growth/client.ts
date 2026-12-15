'use client'

/**
 * After an agent resolves a chat: if ratings are on, ask the customer
 * how it went. Fire-and-forget; silently skipped when ratings are off
 * or the 24-hour window has closed.
 */
export async function askRatingAfterResolve(conversationId: string): Promise<void> {
  try {
    const res = await fetch('/api/growth/settings')
    if (!res.ok) return
    const s = (await res.json()) as { csat_enabled?: boolean }
    if (!s.csat_enabled) return
    await fetch('/api/growth/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversation_id: conversationId, kind: 'rating' }),
    })
  } catch {
    // best effort
  }
}
