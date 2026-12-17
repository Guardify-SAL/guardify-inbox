import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

/** GET /api/platform/me — the signed-in staff member and the sidebar badge counts. */
export async function GET() {
  try {
    const actor = await requirePlatformAdmin()
    const db = supabaseAdmin()
    const [profile, requests, tickets] = await Promise.all([
      db.from('profiles').select('full_name').eq('user_id', actor.userId).maybeSingle(),
      db.from('upgrade_requests').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    ])
    return NextResponse.json({
      name: (profile.data?.full_name as string | undefined) || actor.email,
      email: actor.email,
      counts: { requests: requests.count ?? 0, tickets: tickets.count ?? 0 },
    })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
