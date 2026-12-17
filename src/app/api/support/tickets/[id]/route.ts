import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { SAAS_MODE } from '@/lib/saas/mode'
import { assertSameOrigin } from '@/lib/saas/platform-admin'
import { UUID_RE } from '@/lib/saas/support'

/**
 * GET /api/support/tickets/:id — one ticket of this workspace with its
 * messages. Guardify's internal notes and staff assignments are never sent.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { accountId } = await requireRole('viewer')
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const db = supabaseAdmin()
    const { data: ticket } = await db
      .from('support_tickets')
      .select('id, number, subject, category, priority, status, created_at, updated_at, last_message_at, first_response_at')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()
    if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const [{ data: messages }, { data: settings }] = await Promise.all([
      db
        .from('support_ticket_messages')
        .select('id, author_name, author_kind, body, created_at')
        .eq('ticket_id', id)
        .eq('internal', false)
        .order('created_at')
        .limit(500),
      db.from('platform_settings').select('support_reply_hours').eq('id', 1).maybeSingle(),
    ])
    return NextResponse.json({ ticket, messages: messages ?? [], replyHours: settings?.support_reply_hours ?? 4 })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** PATCH /api/support/tickets/:id — the client marks a ticket solved or reopens it. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    assertSameOrigin(req)
    const { accountId } = await requireRole('agent')
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const body = (await req.json().catch(() => null)) as { status?: string } | null
    const status = body?.status
    if (status !== 'solved' && status !== 'open') return NextResponse.json({ error: 'Invalid status' }, { status: 400 })

    const db = supabaseAdmin()
    const { data, error } = await db
      .from('support_tickets')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('account_id', accountId)
      .neq('status', 'closed')
      .select('id, status')
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(data)
  } catch (err) {
    return toErrorResponse(err)
  }
}
