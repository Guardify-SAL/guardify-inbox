/** A short, human message from a failed Meta/engine call. */
export function readMetaErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.length > 300 ? `${msg.slice(0, 297)}…` : msg || 'WhatsApp rejected the message'
}
