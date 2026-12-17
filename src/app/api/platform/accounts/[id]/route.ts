import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { computeAccess, monthlyPrice, type PlanRow, type SubscriptionRow } from '@/lib/saas/access'
import { audit } from '@/lib/saas/audit'
import { clearAccessCache } from '@/lib/saas/entitlements'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUSES = ['trialing', 'active', 'suspended', 'canceled'] as const

/**
 * PATCH /api/platform/accounts/:id — change a client's plan, status,
 * trial end, paid-until date, AI add-on, custom price or internal notes.
 * `extend_trial_days` adds days to the trial (from now if it has ended).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })

    const db = supabaseAdmin()
    const { data: sub } = await db.from('account_subscriptions').select('*').eq('account_id', id).maybeSingle()
    if (!sub) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 })

    const patch: Record<string, unknown> = {}
    if (typeof body.plan_id === 'string') {
      const { data: plan } = await db.from('plans').select('id').eq('id', body.plan_id).maybeSingle()
      if (!plan) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 })
      patch.plan_id = body.plan_id
    }
    if (typeof body.status === 'string') {
      if (!STATUSES.includes(body.status as (typeof STATUSES)[number])) {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
      }
      patch.status = body.status
    }
    if (typeof body.ai_addon === 'boolean') patch.ai_addon = body.ai_addon
    if (body.custom_price === null || body.custom_price === '') patch.custom_price = null
    else if (body.custom_price !== undefined) {
      const n = Number(body.custom_price)
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: 'Invalid price' }, { status: 400 })
      patch.custom_price = n
    }
    if (body.extra_seats !== undefined) {
      const n = Number(body.extra_seats)
      if (!Number.isInteger(n) || n < 0 || n > 500) return NextResponse.json({ error: 'Extra seats must be 0–500' }, { status: 400 })
      patch.extra_seats = n
    }
    if (typeof body.admin_notes === 'string') patch.admin_notes = body.admin_notes.slice(0, 4000) || null
    for (const k of ['trial_ends_at', 'current_period_end'] as const) {
      if (body[k] === null) patch[k] = null
      else if (typeof body[k] === 'string') {
        const d = new Date(body[k] as string)
        if (Number.isNaN(d.getTime())) return NextResponse.json({ error: `Invalid ${k}` }, { status: 400 })
        patch[k] = d.toISOString()
      }
    }
    if (Number.isInteger(body.extend_trial_days)) {
      const days = Math.min(90, Math.max(1, body.extend_trial_days as number))
      const base = sub.trial_ends_at && new Date(sub.trial_ends_at) > new Date() ? new Date(sub.trial_ends_at) : new Date()
      patch.trial_ends_at = new Date(base.getTime() + days * 86_400_000).toISOString()
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })

    patch.updated_at = new Date().toISOString()
    const { data, error } = await db.from('account_subscriptions').update(patch).eq('account_id', id).select('*').single()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    clearAccessCache(id)

    const { data: acc } = await db.from('accounts').select('name').eq('id', id).maybeSingle()
    const changed = Object.keys(patch).filter((k) => k !== 'updated_at')
    const before: Record<string, unknown> = {}
    for (const k of changed) before[k] = (sub as Record<string, unknown>)[k] ?? null
    const access = 'status' in patch && patch.status === 'suspended'
    await audit(
      { userId: actor.userId, email: actor.email },
      {
        action: access ? 'workspace.suspend' : 'subscription.update',
        category: access || 'status' in patch ? 'access' : 'billing',
        summary: `${access ? 'Suspended workspace' : `Changed ${changed.join(', ').replaceAll('_', ' ')}`} · ${acc?.name ?? id}`,
        accountId: id,
        details: { before, after: Object.fromEntries(changed.map((k) => [k, patch[k]])) },
      },
      req,
    )
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}

/** GET /api/platform/accounts/:id — payments and requests for one client. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePlatformAdmin()
    const { id } = await params
    if (!UUID.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const db = supabaseAdmin()
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const [account, sub, payments, requests, members, tickets, wa, msgCount, charges, settings] = await Promise.all([
      db.from('accounts').select('id, name, owner_user_id, created_at').eq('id', id).maybeSingle(),
      db.from('account_subscriptions').select('*').eq('account_id', id).maybeSingle(),
      db.from('payment_records').select('*').eq('account_id', id).order('created_at', { ascending: false }).limit(50),
      db.from('upgrade_requests').select('*').eq('account_id', id).order('created_at', { ascending: false }).limit(50),
      db.from('profiles').select('user_id, full_name, email, account_role').eq('account_id', id),
      db
        .from('support_tickets')
        .select('id, number, subject, status, priority, last_message_at')
        .eq('account_id', id)
        .order('last_message_at', { ascending: false })
        .limit(20),
      db.from('whatsapp_config').select('display_phone_number').eq('account_id', id).maybeSingle(),
      db
        .from('messages')
        .select('id, conversations!inner(account_id)', { count: 'exact', head: true })
        .eq('conversations.account_id', id)
        .gte('created_at', since),
      db
        .from('message_charges')
        .select('whatsapp_message_id', { count: 'exact', head: true })
        .eq('account_id', id)
        .eq('billable', true)
        .gte('created_at', since),
      db.from('platform_settings').select('grace_days, extra_seat_price').eq('id', 1).maybeSingle(),
    ])
    if (!account.data) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 })
    let plan: PlanRow | null = null
    if (sub.data?.plan_id) {
      const { data } = await db.from('plans').select('*').eq('id', sub.data.plan_id).maybeSingle()
      plan = (data as PlanRow) ?? null
    }
    return NextResponse.json({
      account: account.data,
      subscription: sub.data ?? null,
      plan,
      access: computeAccess((sub.data as SubscriptionRow) ?? null, plan, { graceDays: settings.data?.grace_days ?? 5 }),
      monthlyPrice: monthlyPrice(plan, sub.data as SubscriptionRow | null, Number(settings.data?.extra_seat_price ?? 9)),
      payments: payments.data ?? [],
      requests: requests.data ?? [],
      members: members.data ?? [],
      tickets: tickets.data ?? [],
      whatsapp: wa.data?.display_phone_number ?? null,
      usage: { messages30d: msgCount.count ?? 0, billable30d: charges.count ?? 0 },
    })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
