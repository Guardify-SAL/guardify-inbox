import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

/** GET /api/platform/payments?from=YYYY-MM-DD&to=YYYY-MM-DD — payments across all clients. */
export async function GET(req: Request) {
  try {
    await requirePlatformAdmin()
    const url = new URL(req.url)
    const db = supabaseAdmin()
    let q = db
      .from('payment_records')
      .select('id, account_id, plan_id, amount, currency, method, reference, months, period_start, period_end, recorded_by, created_at, accounts(name)')
      .order('created_at', { ascending: false })
      .limit(500)
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    if (from && !Number.isNaN(Date.parse(from))) q = q.gte('created_at', new Date(from).toISOString())
    if (to && !Number.isNaN(Date.parse(to))) q = q.lt('created_at', new Date(Date.parse(to) + 86_400_000).toISOString())
    const { data, error } = await q
    if (error) throw error

    const recorders = [...new Set((data ?? []).map((p) => p.recorded_by).filter(Boolean))] as string[]
    const { data: people } = recorders.length
      ? await db.from('profiles').select('user_id, full_name, email').in('user_id', recorders)
      : { data: [] }
    const who = new Map((people ?? []).map((p) => [p.user_id as string, (p.full_name as string) || (p.email as string)]))
    return NextResponse.json({
      payments: (data ?? []).map((p) => ({ ...p, recorded_by_name: p.recorded_by ? who.get(p.recorded_by) ?? null : 'System' })),
    })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
