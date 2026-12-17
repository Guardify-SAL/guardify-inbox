import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { checkRateLimit } from '@/lib/rate-limit'
import { SAAS_MODE } from '@/lib/saas/mode'
import { assertSameOrigin } from '@/lib/saas/platform-admin'
import { cleanText, UUID_RE } from '@/lib/saas/support'

/** POST /api/support/tickets/:id/messages — the client replies. Reopens a solved ticket. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    assertSameOrigin(req)
    const { accountId, userId } = await requireRole('agent')
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const limit = checkRateLimit(`support:reply:${userId}`, { limit: 30, windowMs: 10 * 60_000 })
    if (!limit.success) return NextResponse.json({ error: 'Too many messages. Please wait a moment.' }, { status: 429 })

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    const text = cleanText(body?.body, 8000)
    if (!text) return NextResponse.json({ error: 'Message is empty' }, { status: 400 })

    const db = supabaseAdmin()
    const { data: ticket } = await db
      .from('support_tickets')
      .select('id, status')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()
    if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (ticket.status === 'closed') {
      return NextResponse.json({ error: 'This ticket is closed. Please open a new one.' }, { status: 409 })
    }

    const { data: profile } = await db.from('profiles').select('full_name').eq('user_id', userId).maybeSingle()
    const now = new Date().toISOString()
    const { data: message, error } = await db
      .from('support_ticket_messages')
      .insert({
        ticket_id: id,
        author_id: userId,
        author_name: (profile?.full_name as string | undefined) || null,
        author_kind: 'client',
        body: text,
      })
      .select('id, author_name, author_kind, body, created_at')
      .single()
    if (error) throw error
    await db
      .from('support_tickets')
      .update({ status: 'open', last_message_at: now, updated_at: now })
      .eq('id', id)
      .neq('status', 'closed')
    return NextResponse.json(message, { status: 201 })
  } catch (err) {
    return toErrorResponse(err)
  }
}
