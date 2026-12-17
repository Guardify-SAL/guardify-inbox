import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { clearAccessCache } from '@/lib/saas/entitlements'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { cleanText, UUID_RE } from '@/lib/saas/support'

const METHODS = ['whish', 'omt', 'bank', 'cash', 'card', 'other'] as const
const MAX_AMOUNT = 99_999_999.99 // NUMERIC(10, 2)

/**
 * POST /api/platform/accounts/:id/payments — record a payment Guardify
 * received (Whish, OMT, bank, cash…). One database call locks the
 * subscription, extends the paid period by `months` (from the current end
 * if still running), activates the plan and closes open plan requests.
 * `idempotency_key` (a UUID per dialog) makes a double-click harmless.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })

    if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount < 0 || body.amount > MAX_AMOUNT) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 })
    }
    const amount = Math.round(body.amount * 100) / 100
    const months = Number.isInteger(body.months) ? (body.months as number) : 1
    if (months < 1 || months > 36) return NextResponse.json({ error: 'Months must be 1–36' }, { status: 400 })
    const method = body.method as string
    if (!METHODS.includes(method as (typeof METHODS)[number])) {
      return NextResponse.json({ error: 'Invalid payment method' }, { status: 400 })
    }
    const currency = typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : 'USD'
    const reference = cleanText(body.reference, 200) || null
    let extraSeats: number | null = null
    if (body.extra_seats !== undefined) {
      if (!Number.isInteger(body.extra_seats) || (body.extra_seats as number) < 0 || (body.extra_seats as number) > 500) {
        return NextResponse.json({ error: 'Extra seats must be 0–500' }, { status: 400 })
      }
      extraSeats = body.extra_seats as number
    }
    const aiAddon = typeof body.ai_addon === 'boolean' ? body.ai_addon : null
    const idempotencyKey = typeof body.idempotency_key === 'string' && UUID_RE.test(body.idempotency_key) ? body.idempotency_key : null

    const db = supabaseAdmin()
    const { data: sub } = await db.from('account_subscriptions').select('plan_id').eq('account_id', id).maybeSingle()
    if (!sub) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 })
    let planId = sub.plan_id as string
    if (body.plan_id !== undefined) {
      const { data: plan } = typeof body.plan_id === 'string' ? await db.from('plans').select('id').eq('id', body.plan_id).maybeSingle() : { data: null }
      if (!plan) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 })
      planId = plan.id as string
    }

    const { data, error } = await db.rpc('record_platform_payment', {
      p_account_id: id,
      p_plan_id: planId,
      p_amount: amount,
      p_currency: currency,
      p_method: method,
      p_reference: reference,
      p_months: months,
      p_recorded_by: actor.userId,
      p_idempotency_key: idempotencyKey,
      p_extra_seats: extraSeats,
      p_ai_addon: aiAddon,
    })
    if (error) {
      console.error('[platform/payments] record failed:', error.message)
      return NextResponse.json({ error: 'Could not record the payment' }, { status: 500 })
    }
    const result = data as { payment: Record<string, unknown>; subscription: Record<string, unknown>; duplicate: boolean }
    clearAccessCache(id)

    if (!result.duplicate) {
      const { data: acc } = await db.from('accounts').select('name').eq('id', id).maybeSingle()
      await audit(
        { userId: actor.userId, email: actor.email },
        {
          action: 'payment.record',
          category: 'billing',
          summary: `Recorded payment ${currency} ${amount.toFixed(2)} · ${method}${reference ? ` ${reference}` : ''} · ${acc?.name ?? id}`,
          accountId: id,
          details: { amount, currency, method, reference, months, plan_id: planId, period_end: result.payment.period_end },
        },
        req,
      )
    }
    return NextResponse.json({ payment: result.payment, subscription: result.subscription }, { status: result.duplicate ? 200 : 201 })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
