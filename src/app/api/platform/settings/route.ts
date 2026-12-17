import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { clearAccessCache } from '@/lib/saas/entitlements'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

export async function GET() {
  try {
    await requirePlatformAdmin()
    const { data, error } = await supabaseAdmin().from('platform_settings').select('*').eq('id', 1).maybeSingle()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}

/** PUT /api/platform/settings — trial length, grace days, AI add-on wording/price, payment instructions, support contacts. */
export async function PUT(req: Request) {
  try {
    const actor = await requirePlatformAdmin(req)
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    const db = supabaseAdmin()
    const patch: Record<string, unknown> = {}

    const int = (k: string, min: number, max: number) => {
      if (body[k] === undefined) return
      const n = Number(body[k])
      if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${k} must be ${min}–${max}`)
      patch[k] = n
    }
    try {
      int('trial_days', 0, 90)
      int('grace_days', 0, 30)
      int('support_reply_hours', 1, 168)
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 })
    }
    if (typeof body.trial_plan_id === 'string') {
      const { data: plan } = await db.from('plans').select('id').eq('id', body.trial_plan_id).maybeSingle()
      if (!plan) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 })
      patch.trial_plan_id = body.trial_plan_id
    }
    if (body.ai_addon_price !== undefined) {
      const n = Number(body.ai_addon_price)
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: 'Invalid AI add-on price' }, { status: 400 })
      patch.ai_addon_price = n
    }
    if (typeof body.ai_addon_note === 'string' && body.ai_addon_note.trim()) patch.ai_addon_note = body.ai_addon_note.trim().slice(0, 500)
    if (typeof body.payment_instructions === 'string' && body.payment_instructions.trim()) {
      patch.payment_instructions = body.payment_instructions.trim().slice(0, 3000)
    }
    if (body.extra_seat_price !== undefined) {
      const n = Number(body.extra_seat_price)
      if (!Number.isFinite(n) || n < 0 || n > 10_000) return NextResponse.json({ error: 'Invalid seat price' }, { status: 400 })
      patch.extra_seat_price = n
    }
    if (typeof body.signups_enabled === 'boolean') patch.signups_enabled = body.signups_enabled
    if (Array.isArray(body.payment_methods)) {
      const allowed = ['bank', 'whish', 'omt', 'cash', 'card', 'other']
      const list = [...new Set((body.payment_methods as unknown[]).filter((m): m is string => typeof m === 'string' && allowed.includes(m)))]
      if (!list.length) return NextResponse.json({ error: 'Keep at least one payment method' }, { status: 400 })
      patch.payment_methods = list
    }
    if (typeof body.support_email === 'string' && body.support_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.support_email.trim())) {
      return NextResponse.json({ error: 'Invalid support email' }, { status: 400 })
    }
    for (const k of ['support_email', 'support_whatsapp']) {
      if (typeof body[k] === 'string') patch[k] = (body[k] as string).trim().slice(0, 120) || null
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
    patch.updated_at = new Date().toISOString()

    const { data: before } = await db.from('platform_settings').select('*').eq('id', 1).maybeSingle()
    const { data, error } = await db.from('platform_settings').update(patch).eq('id', 1).select('*').single()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    clearAccessCache()
    const changed = Object.keys(patch).filter((k) => k !== 'updated_at' && JSON.stringify(patch[k]) !== JSON.stringify(before?.[k]))
    if (changed.length) {
      await audit(
        { userId: actor.userId, email: actor.email },
        {
          action: 'settings.update',
          category: 'settings',
          summary: `Changed platform settings: ${changed.join(', ').replaceAll('_', ' ')}`,
          details: { before: Object.fromEntries(changed.map((k) => [k, before?.[k] ?? null])), after: Object.fromEntries(changed.map((k) => [k, patch[k]])) },
        },
        req,
      )
    }
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}
