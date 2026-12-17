import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { cleanText, UUID_RE } from '@/lib/saas/support'

/**
 * POST /api/platform/tickets/:id/messages — Guardify replies to the client,
 * or adds an internal note (`internal: true`) only staff can see.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    const text = cleanText(body?.body, 8000)
    if (!text) return NextResponse.json({ error: 'Message is empty' }, { status: 400 })
    const internal = body?.internal === true

    const db = supabaseAdmin()
    const { data: ticket } = await db
      .from('support_tickets')
      .select('id, number, account_id, first_response_at, assigned_to')
      .eq('id', id)
      .maybeSingle()
    if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const { data: me } = await db.from('profiles').select('full_name').eq('user_id', actor.userId).maybeSingle()
    const { data: message, error } = await db
      .from('support_ticket_messages')
      .insert({
        ticket_id: id,
        author_id: actor.userId,
        author_name: (me?.full_name as string | undefined) || 'Guardify team',
        author_kind: 'staff',
        body: text,
        internal,
      })
      .select('id, author_id, author_name, author_kind, body, internal, created_at')
      .single()
    if (error) throw error

    if (!internal) {
      const now = new Date().toISOString()
      await db
        .from('support_tickets')
        .update({
          status: 'pending',
          last_message_at: now,
          updated_at: now,
          first_response_at: ticket.first_response_at ?? now,
          assigned_to: ticket.assigned_to ?? actor.userId,
        })
        .eq('id', id)
    }
    await audit(
      { userId: actor.userId, email: actor.email },
      {
        action: internal ? 'ticket.note' : 'ticket.reply',
        category: 'support',
        summary: `${internal ? 'Added internal note on' : 'Replied to'} ticket #${ticket.number}`,
        accountId: ticket.account_id as string,
        details: { ticket: id },
      },
      req,
    )
    return NextResponse.json(message, { status: 201 })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
