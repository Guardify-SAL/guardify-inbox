import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { checkRateLimit } from '@/lib/rate-limit'
import { SAAS_MODE } from '@/lib/saas/mode'
import { assertSameOrigin } from '@/lib/saas/platform-admin'
import { cleanText, isOneOf, TICKET_CATEGORIES, TICKET_PRIORITIES } from '@/lib/saas/support'

const LIST_FIELDS =
  'id, number, subject, category, priority, status, created_at, updated_at, last_message_at, first_response_at'

/** GET /api/support/tickets — this workspace's tickets, newest activity first. */
export async function GET() {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { accountId } = await requireRole('viewer')
    const db = supabaseAdmin()
    const [tickets, settings] = await Promise.all([
      db
        .from('support_tickets')
        .select(LIST_FIELDS)
        .eq('account_id', accountId)
        .order('last_message_at', { ascending: false })
        .limit(200),
      db.from('platform_settings').select('support_email, support_whatsapp, support_reply_hours').eq('id', 1).maybeSingle(),
    ])
    if (tickets.error) throw tickets.error
    return NextResponse.json({ tickets: tickets.data ?? [], settings: settings.data ?? null })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** POST /api/support/tickets — open a ticket with a first message. */
export async function POST(req: Request) {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    assertSameOrigin(req)
    const { accountId, userId } = await requireRole('agent')

    const limit = checkRateLimit(`support:new:${userId}`, { limit: 10, windowMs: 60 * 60_000 })
    if (!limit.success) return NextResponse.json({ error: 'Too many tickets. Please try again later.' }, { status: 429 })

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    const subject = cleanText(body.subject, 200)
    const message = cleanText(body.message, 8000)
    if (subject.length < 3) return NextResponse.json({ error: 'Please add a short subject' }, { status: 400 })
    if (!message) return NextResponse.json({ error: 'Please describe the problem' }, { status: 400 })
    const category = isOneOf(TICKET_CATEGORIES, body.category) ? body.category : 'question'
    // Clients can flag high, but only Guardify can set urgent.
    const priority = isOneOf(TICKET_PRIORITIES, body.priority) && body.priority !== 'urgent' ? body.priority : 'normal'

    const db = supabaseAdmin()
    const { count } = await db
      .from('support_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .in('status', ['open', 'pending'])
    if ((count ?? 0) >= 20) {
      return NextResponse.json({ error: 'You have many open tickets. Please reply on an existing one.' }, { status: 409 })
    }

    const { data: profile } = await db.from('profiles').select('full_name').eq('user_id', userId).maybeSingle()
    const { data: ticket, error } = await db
      .from('support_tickets')
      .insert({ account_id: accountId, created_by: userId, subject, category, priority })
      .select(LIST_FIELDS)
      .single()
    if (error || !ticket) throw error ?? new Error('ticket insert failed')

    const { error: msgErr } = await db.from('support_ticket_messages').insert({
      ticket_id: ticket.id,
      author_id: userId,
      author_name: (profile?.full_name as string | undefined) || null,
      author_kind: 'client',
      body: message,
    })
    if (msgErr) {
      await db.from('support_tickets').delete().eq('id', ticket.id)
      throw msgErr
    }
    return NextResponse.json(ticket, { status: 201 })
  } catch (err) {
    return toErrorResponse(err)
  }
}
