import type { SupabaseClient } from '@supabase/supabase-js'
import webpush from 'web-push'

import { decrypt, encrypt } from '@/lib/whatsapp/encryption'

export interface VapidKeys {
  publicKey: string
  privateKey: string
}

let cache: Promise<VapidKeys | null> | null = null

/**
 * The Web Push (VAPID) key pair. Uses NEXT_PUBLIC_VAPID_PUBLIC_KEY /
 * VAPID_PRIVATE_KEY when set; otherwise creates a pair once and keeps
 * it in the server-only `push_keys` table (private key encrypted), so
 * notifications work without touching the host's environment.
 * Null when neither is available (e.g. before migration 070).
 */
export function getVapidKeys(db: SupabaseClient): Promise<VapidKeys | null> {
  if (!cache) {
    cache = load(db).catch((err) => {
      console.error('[push] keys unavailable:', err instanceof Error ? err.message : err)
      cache = null
      return null
    })
  }
  return cache
}

async function load(db: SupabaseClient): Promise<VapidKeys | null> {
  const envPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const envPriv = process.env.VAPID_PRIVATE_KEY
  if (envPub && envPriv) return { publicKey: envPub, privateKey: envPriv }

  const read = async () => {
    const { data, error } = await db.from('push_keys').select('public_key, private_key_enc').eq('id', 1).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? { publicKey: data.public_key as string, privateKey: decrypt(data.private_key_enc as string) } : null
  }
  const existing = await read()
  if (existing) return existing

  const fresh = webpush.generateVAPIDKeys()
  // ignoreDuplicates: if another server instance won the race, keep theirs.
  await db
    .from('push_keys')
    .upsert({ id: 1, public_key: fresh.publicKey, private_key_enc: encrypt(fresh.privateKey) }, { onConflict: 'id', ignoreDuplicates: true })
  return read()
}

/** For tests. */
export function resetVapidCache() {
  cache = null
}
