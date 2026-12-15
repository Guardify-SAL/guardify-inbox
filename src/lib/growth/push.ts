import type { SupabaseClient } from '@supabase/supabase-js'
import webpush from 'web-push'

import { getVapidKeys } from './push-keys'

/**
 * Web Push to the team's phones and browsers (Guardify Inbox installed
 * as an app). Keys come from getVapidKeys(); without them every call
 * is a silent no-op.
 */
export interface PushPayload {
  title: string
  body: string
  /** Page to open when the notification is tapped. */
  url: string
  /** Same tag replaces the previous notification (one per chat). */
  tag?: string
}

let configuredFor: string | null = null
/** Loads the VAPID keys and configures web-push. False when push can't be used. */
export async function pushConfigured(db: SupabaseClient): Promise<boolean> {
  const keys = await getVapidKeys(db)
  if (!keys) return false
  if (configuredFor !== keys.publicKey) {
    try {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:cedric.kohof@guardify.cloud', keys.publicKey, keys.privateKey)
      configuredFor = keys.publicKey
    } catch (err) {
      console.error('[push] bad VAPID keys:', err instanceof Error ? err.message : err)
      return false
    }
  }
  return true
}

/** Trims text for a notification body. */
export function pushBody(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/**
 * Sends to every subscription of the account, or only to `userIds`.
 * Drops subscriptions the push service says are gone (404/410).
 * Never throws; returns how many were delivered.
 */
export async function sendPush(
  db: SupabaseClient,
  args: { accountId: string; userIds?: string[]; payload: PushPayload },
): Promise<number> {
  if (!(await pushConfigured(db))) return 0
  try {
    let q = db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('account_id', args.accountId)
    if (args.userIds?.length) q = q.in('user_id', args.userIds)
    const { data, error } = await q
    if (error || !data?.length) return 0
    const body = JSON.stringify(args.payload)
    let sent = 0
    await Promise.all(
      data.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            body,
            { TTL: 60 * 60, urgency: 'high' },
          )
          sent++
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode
          if (code === 404 || code === 410) {
            await db.from('push_subscriptions').delete().eq('id', s.id)
          } else {
            console.error('[push] send failed:', code ?? (err instanceof Error ? err.message : err))
          }
        }
      }),
    )
    return sent
  } catch (err) {
    console.error('[push] failed:', err instanceof Error ? err.message : err)
    return 0
  }
}
