import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit'
import { SAAS_MODE } from '@/lib/saas/mode'
import { assertSameOrigin } from '@/lib/saas/platform-admin'

const METHODS = ['whish', 'omt', 'bank', 'cash', 'other'] as const
const KINDS = ['plan', 'seats', 'ai'] as const

/**
 * POST /api/billing/request — a workspace admin asks Guardify for a plan,
 * a renewal, extra seats or the AI add-on. Guardify confirms the payment
 * and activates it from the admin console.
 */
export async function POST(req: Request) {
  try {
    if (!SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    assertSameOrigin(req)
    const { accountId, userId } = await requireRole('admin')

    const limit = checkRateLimit(`billing:request:${userId}`, RATE_LIMITS.adminAction)
    if (!limit.success) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })

    const kind = KINDS.includes(body.kind as (typeof KINDS)[number]) ? (body.kind as (typeof KINDS)[number]) : 'plan'
    const months = Number.isInteger(body.months) ? Math.min(36, Math.max(1, body.months as number)) : 1
    const method = METHODS.includes(body.method as (typeof METHODS)[number]) ? (body.method as string) : null
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) || null : null

    const db = supabaseAdmin()
    const { data: sub } = await db
      .from('account_subscriptions')
      .select('plan_id')
      .eq('account_id', accountId)
      .maybeSingle()
    if (!sub) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 })

    let planId = sub.plan_id as string
    let extraSeats: number | null = null
    let aiAddon = body.ai_addon === true
    if (kind === 'plan') {
      planId = typeof body.plan_id === 'string' ? body.plan_id : ''
      const { data: plan } = await db.from('plans').select('id').eq('id', planId).eq('is_public', true).maybeSingle()
      if (!plan) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 })
    } else if (kind === 'seats') {
      const n = Number(body.extra_seats)
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        return NextResponse.json({ error: 'Choose between 1 and 100 seats' }, { status: 400 })
      }
      extraSeats = n
    } else {
      aiAddon = true
    }

    const { count } = await db
      .from('upgrade_requests')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .eq('status', 'open')
    if ((count ?? 0) >= 3) {
      return NextResponse.json(
        { error: 'You already have open requests. Guardify will contact you shortly.' },
        { status: 409 },
      )
    }

    const { data, error } = await db
      .from('upgrade_requests')
      .insert({
        account_id: accountId,
        requested_by: userId,
        kind,
        plan_id: planId,
        ai_addon: aiAddon,
        extra_seats: extraSeats,
        months,
        method,
        note,
      })
      .select('id, kind, plan_id, ai_addon, extra_seats, months, method, note, status, created_at')
      .single()
    if (error) {
      console.error('[billing/request] insert failed:', error.message)
      return NextResponse.json({ error: 'Could not send the request' }, { status: 500 })
    }
    return NextResponse.json(data, { status: 201 })
  } catch (err) {
    return toErrorResponse(err)
  }
}
