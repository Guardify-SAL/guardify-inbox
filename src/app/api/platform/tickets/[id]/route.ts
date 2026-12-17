import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { isOneOf, TICKET_PRIORITIES, TICKET_STATUSES, UUID_RE } from '@/lib/saas/support'

async function staffList() {
  const db = supabaseAdmin()
  const { data: admins } = await db.from('platform_admins').select('user_id')
  const ids = (admins ?? []).map((a) => a.user_id as string)
  if (!ids.length) return []
  const { data } = await db.from('profiles').select('user_id, full_name, email').in('user_id', ids)
  return (data ?? []).map((p) => ({ user_id: p.user_id as string, name: (p.full_name as string) || (p.email as string) }))
}

/** GET /api/platform/tickets/:id — full thread, internal notes included. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePlatformAdmin()
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const db = supabaseAdmin()
    const { data: ticket } = await db
      .from('support_tickets')
      .select('*, accounts(id, name)')
      .eq('id', id)
      .maybeSingle()
    if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const [{ data: messages }, { data: sub }, staff] = await Promise.all([
      db
        .from('support_ticket_messages')
        .select('id, author_id, author_name, author_kind, body, internal, created_at')
        .eq('ticket_id', id)
        .order('created_at')
        .limit(1000),
      db.from('account_subscriptions').select('plan_id, status').eq('account_id', ticket.account_id).maybeSingle(),
      staffList(),
    ])
    return NextResponse.json({ ticket, messages: messages ?? [], subscription: sub ?? null, staff })
  } catch (err) {
    return platformErrorResponse(err)
  }
}

/** PATCH /api/platform/tickets/:id — status, priority or assignee. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })

    const patch: Record<string, unknown> = {}
    if (body.status !== undefined) {
      if (!isOneOf(TICKET_STATUSES, body.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
      patch.status = body.status
    }
    if (body.priority !== undefined) {
      if (!isOneOf(TICKET_PRIORITIES, body.priority)) return NextResponse.json({ error: 'Invalid priority' }, { status: 400 })
      patch.priority = body.priority
    }
    if (body.assigned_to !== undefined) {
      if (body.assigned_to === null) patch.assigned_to = null
      else {
        const staff = await staffList()
        if (typeof body.assigned_to !== 'string' || !staff.some((s) => s.user_id === body.assigned_to)) {
          return NextResponse.json({ error: 'Assignee must be Guardify staff' }, { status: 400 })
        }
        patch.assigned_to = body.assigned_to
      }
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
    patch.updated_at = new Date().toISOString()

    const db = supabaseAdmin()
    const { data, error } = await db
      .from('support_tickets')
      .update(patch)
      .eq('id', id)
      .select('id, number, status, priority, assigned_to, account_id')
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    await audit(
      { userId: actor.userId, email: actor.email },
      {
        action: 'ticket.update',
        category: 'support',
        summary: `Updated ticket #${data.number}: ${Object.keys(patch).filter((k) => k !== 'updated_at').map((k) => `${k.replace('_', ' ')} ${patch[k] ?? 'none'}`).join(', ')}`,
        accountId: data.account_id as string,
        details: { ticket: id, ...patch },
      },
      req,
    )
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}
