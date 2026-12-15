import { afterEach, describe, expect, it, vi } from 'vitest'

process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'a'.repeat(64)
import { getVapidKeys, resetVapidCache } from './push-keys'

function fakeDb(initial: { public_key: string; private_key_enc: string } | null) {
  let row = initial
  const upsert = vi.fn(async (r: { public_key: string; private_key_enc: string }) => {
    if (!row) row = r
    return { error: null }
  })
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
      upsert,
    }),
  }
  return { db, upsert }
}

afterEach(() => {
  resetVapidCache()
  delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
})

describe('getVapidKeys', () => {
  it('creates a key pair once and stores the private key encrypted', async () => {
    const { db, upsert } = fakeDb(null)
    const keys = await getVapidKeys(db as never)
    expect(keys?.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/)
    expect(upsert).toHaveBeenCalledTimes(1)
    const stored = upsert.mock.calls[0][0] as { private_key_enc: string }
    expect(stored.private_key_enc).not.toContain(keys!.privateKey)
    expect(await getVapidKeys(db as never)).toBe(keys) // cached
  })
  it('prefers keys from the environment', async () => {
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'pub'
    process.env.VAPID_PRIVATE_KEY = 'priv'
    const { db, upsert } = fakeDb(null)
    expect(await getVapidKeys(db as never)).toEqual({ publicKey: 'pub', privateKey: 'priv' })
    expect(upsert).not.toHaveBeenCalled()
  })
  it('returns null instead of throwing when the table is missing', async () => {
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'missing' } }) }) }) }) }
    expect(await getVapidKeys(db as never)).toBeNull()
  })
})
