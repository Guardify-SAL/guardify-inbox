/** True when the customer wrote within the last 24 hours (free-form messages allowed). Browser-safe. */
export function withinServiceWindow(lastInboundAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastInboundAt) return false
  const t = new Date(lastInboundAt).getTime()
  return Number.isFinite(t) && now - t < 24 * 60 * 60 * 1000
}
