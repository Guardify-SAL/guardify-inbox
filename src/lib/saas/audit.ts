/**
 * Append-only audit log for Guardify staff actions on inbox.guardify.cloud.
 * Rows can never be changed or deleted (database trigger), so every
 * billing, access and support action leaves a permanent trace.
 */
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { getClientIp } from '@/lib/rate-limit'

export type AuditCategory = 'billing' | 'access' | 'plans' | 'support' | 'security' | 'settings' | 'other'

export interface AuditActor {
  userId: string | null
  email: string | null
}

export interface AuditEntry {
  action: string
  category: AuditCategory
  summary: string
  accountId?: string | null
  details?: Record<string, unknown>
}

/** Keep secrets and huge values out of the log. */
function sanitize(details: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!details) return {}
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(details)) {
    if (/token|secret|password|key/i.test(k)) continue
    if (typeof v === 'string') out[k] = v.slice(0, 500)
    else if (v === null || typeof v === 'number' || typeof v === 'boolean') out[k] = v
    else {
      try {
        const s = JSON.stringify(v)
        out[k] = s.length > 2000 ? `${s.slice(0, 2000)}…` : v
      } catch {
        out[k] = String(v)
      }
    }
  }
  return out
}

/**
 * Write one audit row. Never throws: a failed audit write is logged to the
 * server console, and the caller's action still completes.
 */
export async function audit(actor: AuditActor, entry: AuditEntry, req?: Request): Promise<void> {
  try {
    const { error } = await supabaseAdmin()
      .from('platform_audit_log')
      .insert({
        actor_id: actor.userId,
        actor_email: actor.email,
        action: entry.action.slice(0, 80),
        category: entry.category,
        summary: entry.summary.slice(0, 500),
        target_account: entry.accountId ?? null,
        details: sanitize(entry.details),
        ip: req ? getClientIp(req) : null,
      })
    if (error) console.error('[audit] insert failed:', error.message)
  } catch (err) {
    console.error('[audit] insert failed:', err instanceof Error ? err.message : err)
  }
}

/** Mask an IP for display (keeps the first two parts). */
export function maskIp(ip: string | null): string | null {
  if (!ip || ip === 'unknown') return null
  if (ip.includes('.')) {
    const p = ip.split('.')
    return p.length === 4 ? `${p[0]}.${p[1]}.x.x` : ip
  }
  const p = ip.split(':')
  return p.length > 2 ? `${p[0]}:${p[1]}:…` : ip
}
