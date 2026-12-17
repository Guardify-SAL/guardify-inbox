import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** PATCH /api/platform/requests/:id — mark a client's plan request done or dismissed. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const body = (await req.json().catch(() => null)) as { status?: string } | null
    const status = body?.status
    if (status !== 'done' && status !== 'dismissed' && status !== 'open') {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }
    const { data, error } = await supabaseAdmin()
      .from('upgrade_requests')
      .update({ status, handled_at: status === 'open' ? null : new Date().toISOString() })
      .eq('id', id)
      .select('*, accounts(name)')
      .maybeSingle()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    await audit(
      { userId: actor.userId, email: actor.email },
      {
        action: `request.${status}`,
        category: 'billing',
        summary: `Marked plan request ${status} · ${(data.accounts as { name?: string } | null)?.name ?? data.account_id}`,
        accountId: data.account_id as string,
        details: { request: id, kind: data.kind, plan_id: data.plan_id },
      },
      req,
    )
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}
