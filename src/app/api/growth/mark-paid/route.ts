import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { addContactTagAndDispatch } from '@/lib/contacts/tag-events'

/**
 * POST /api/growth/mark-paid { deal_id }
 * Moves the deal to its pipeline's "Paid…" stage and adds the "Paid"
 * tag, which fires your existing "Paid → thank you" automation.
 */
export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent')
    const body = (await req.json().catch(() => null)) as { deal_id?: unknown } | null
    const dealId = typeof body?.deal_id === 'string' ? body.deal_id : null
    if (!dealId) return NextResponse.json({ error: 'deal_id is required' }, { status: 400 })

    const { data: deal } = await ctx.supabase
      .from('deals')
      .select('id, pipeline_id, contact_id')
      .eq('id', dealId)
      .eq('account_id', ctx.accountId)
      .maybeSingle()
    if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 })

    const { data: stages } = await ctx.supabase.from('pipeline_stages').select('id, name').eq('pipeline_id', deal.pipeline_id)
    const paid = (stages ?? []).find((s) => s.name.trim().toLowerCase().startsWith('paid'))
    if (!paid) return NextResponse.json({ error: 'This pipeline has no stage starting with "Paid"' }, { status: 409 })

    const { error } = await ctx.supabase
      .from('deals')
      .update({ stage_id: paid.id, updated_at: new Date().toISOString() })
      .eq('id', dealId)
      .eq('account_id', ctx.accountId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    let tagged = false
    if (deal.contact_id) {
      const { data: tag } = await ctx.supabase.from('tags').select('id').eq('account_id', ctx.accountId).ilike('name', 'paid').limit(1)
      if (tag?.[0]) {
        const r = await addContactTagAndDispatch({ db: ctx.supabase, accountId: ctx.accountId, contactId: deal.contact_id, tagId: tag[0].id })
        tagged = r.added
      }
    }
    return NextResponse.json({ ok: true, stage_id: paid.id, tagged })
  } catch (err) {
    return toErrorResponse(err)
  }
}
