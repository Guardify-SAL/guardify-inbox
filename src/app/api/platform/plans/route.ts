import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { clearAccessCache } from '@/lib/saas/entitlements'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

/** GET /api/platform/plans — all plans, including hidden ones. */
export async function GET() {
  try {
    await requirePlatformAdmin()
    const { data, error } = await supabaseAdmin().from('plans').select('*').order('sort_order')
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    return NextResponse.json({ plans: data ?? [] })
  } catch (err) {
    return platformErrorResponse(err)
  }
}

const BOOLS = [
  'broadcasts_enabled',
  'automations_enabled',
  'flows_enabled',
  'api_enabled',
  'integrations_enabled',
  'is_public',
] as const

/** PUT /api/platform/plans — update one plan's price, limits, features and wording. */
export async function PUT(req: Request) {
  try {
    const actor = await requirePlatformAdmin(req)
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body.id !== 'string') return NextResponse.json({ error: 'Plan id required' }, { status: 400 })

    const patch: Record<string, unknown> = {}
    if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 60)
    if (typeof body.tagline === 'string') patch.tagline = body.tagline.trim().slice(0, 200) || null
    if (body.price_monthly === null || body.price_monthly === '') patch.price_monthly = null
    else if (body.price_monthly !== undefined) {
      const n = Number(body.price_monthly)
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: 'Invalid price' }, { status: 400 })
      patch.price_monthly = n
    }
    if (typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency)) patch.currency = body.currency
    if (body.max_members === null || body.max_members === '') patch.max_members = null
    else if (body.max_members !== undefined) {
      const n = Number(body.max_members)
      if (!Number.isInteger(n) || n < 1 || n > 10_000) return NextResponse.json({ error: 'Invalid member limit' }, { status: 400 })
      patch.max_members = n
    }
    for (const k of BOOLS) if (typeof body[k] === 'boolean') patch[k] = body[k]
    if (Array.isArray(body.features)) {
      patch.features = (body.features as unknown[])
        .filter((f): f is string => typeof f === 'string')
        .map((f) => f.trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 15)
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
    patch.updated_at = new Date().toISOString()

    const db = supabaseAdmin()
    const { data: before } = await db.from('plans').select('*').eq('id', body.id).maybeSingle()
    if (!before) return NextResponse.json({ error: 'Unknown plan' }, { status: 404 })
    const { data, error } = await db.from('plans').update(patch).eq('id', body.id).select('*').single()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    clearAccessCache()
    const changed = Object.keys(patch).filter((k) => k !== 'updated_at' && JSON.stringify(patch[k]) !== JSON.stringify(before[k]))
    if (changed.length) {
      const price =
        changed.includes('price_monthly') ? ` price ${before.price_monthly ?? 'custom'} → ${patch.price_monthly ?? 'custom'}` : ''
      await audit(
        { userId: actor.userId, email: actor.email },
        {
          action: 'plan.update',
          category: 'plans',
          summary: `Changed ${before.name}${price || ` ${changed.join(', ').replaceAll('_', ' ')}`}`,
          details: { plan: body.id, before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, patch[k]])) },
        },
        req,
      )
    }
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}
