import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { minutesToTarget } from '@/lib/saas/support'

/**
 * GET /api/platform/tickets?view=open|mine|solved&q= — every client ticket
 * with its reply-target state.
 */
export async function GET(req: Request) {
  try {
    const actor = await requirePlatformAdmin()
    const url = new URL(req.url)
    const view = url.searchParams.get('view') ?? 'open'
    const search = (url.searchParams.get('q') ?? '').trim().slice(0, 100)

    const db = supabaseAdmin()
    let q = db
      .from('support_tickets')
      .select('id, number, subject, category, priority, status, assigned_to, account_id, created_at, last_message_at, first_response_at, accounts(name)')
      .order('last_message_at', { ascending: false })
      .limit(300)
    if (view === 'solved') q = q.in('status', ['solved', 'closed'])
    else q = q.in('status', ['open', 'pending'])
    if (view === 'mine') q = q.eq('assigned_to', actor.userId)
    if (search) {
      const n = Number(search.replace(/^#/, ''))
      q = Number.isInteger(n) && n > 0 ? q.eq('number', n) : q.ilike('subject', `%${search.replace(/[%_\\,()"*]/g, ' ')}%`)
    }

    const [{ data, error }, { data: settings }, counts] = await Promise.all([
      q,
      db.from('platform_settings').select('support_reply_hours').eq('id', 1).maybeSingle(),
      Promise.all([
        db.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['open', 'pending']),
        db.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['open', 'pending']).eq('assigned_to', actor.userId),
      ]),
    ])
    if (error) throw error
    const hours = settings?.support_reply_hours ?? 4
    return NextResponse.json({
      replyHours: hours,
      counts: { open: counts[0].count ?? 0, mine: counts[1].count ?? 0 },
      tickets: (data ?? []).map((t) => ({
        ...t,
        minutesToTarget: t.status === 'open' ? minutesToTarget(t.last_message_at as string, hours) : null,
      })),
    })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
