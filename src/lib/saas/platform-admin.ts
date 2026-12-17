/**
 * Guardify staff who manage every client workspace on inbox.guardify.cloud.
 * A user is a platform admin only when listed in the `platform_admins`
 * table (added by Guardify directly in the database). There is deliberately
 * no email-based shortcut: anyone can sign up on the public site, so an
 * email address alone must never grant staff access.
 */
import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { createClient } from '@/lib/supabase/server'
import { SAAS_MODE } from './mode'

export class PlatformAdminError extends Error {
  constructor(readonly status: 401 | 403 | 404, message: string) {
    super(message)
    this.name = 'PlatformAdminError'
  }
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  if (!SAAS_MODE) return false
  const { data } = await supabaseAdmin().from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle()
  return !!data
}

/**
 * Defence in depth against cross-site requests: a state-changing call must
 * come from this site (Origin, or Referer when Origin is absent).
 */
export function assertSameOrigin(req: Request): void {
  const method = req.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return
  const source = req.headers.get('origin') ?? req.headers.get('referer')
  if (!source) throw new PlatformAdminError(403, 'Forbidden')
  let sourceHost: string
  try {
    sourceHost = new URL(source).host.toLowerCase()
  } catch {
    throw new PlatformAdminError(403, 'Forbidden')
  }
  // Hosts this site answers on: its public URL, plus the host the request
  // reached (first value only when a proxy sends a list).
  const allowed = new Set<string>()
  const site = process.env.NEXT_PUBLIC_SITE_URL
  if (site) {
    try {
      allowed.add(new URL(site).host.toLowerCase())
    } catch {
      /* ignore a malformed env value */
    }
  }
  for (const h of [req.headers.get('x-forwarded-host'), req.headers.get('host')]) {
    const first = h?.split(',')[0]?.trim().toLowerCase()
    if (first) allowed.add(first)
  }
  if (!allowed.has(sourceHost)) throw new PlatformAdminError(403, 'Forbidden')
}

export async function requirePlatformAdmin(req?: Request): Promise<{ userId: string; email: string | null }> {
  // Hidden entirely on Guardify's own inbox.
  if (!SAAS_MODE) throw new PlatformAdminError(404, 'Not found')
  if (req) assertSameOrigin(req)
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new PlatformAdminError(401, 'Unauthorized')
  const ok = await isPlatformAdmin(user.id)
  if (!ok) throw new PlatformAdminError(403, 'Forbidden')
  return { userId: user.id, email: user.email ?? null }
}

export function platformErrorResponse(err: unknown): NextResponse {
  if (err instanceof PlatformAdminError) {
    return NextResponse.json({ error: err.message }, { status: err.status })
  }
  console.error('[platform] error:', err)
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
}
