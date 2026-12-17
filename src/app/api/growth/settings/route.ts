import { assertCanUse, assertFeature } from '@/lib/saas/entitlements'
import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { loadGrowthSettings, publicGrowthSettings } from '@/lib/growth/settings'
import { encrypt } from '@/lib/whatsapp/encryption'

/** GET: the account's growth switches (any agent; the Shopify secret is never returned). */
export async function GET() {
  try {
    const { supabase, accountId } = await requireRole('agent')
    const settings = await loadGrowthSettings(supabase, accountId)
    return NextResponse.json(publicGrowthSettings(settings))
  } catch (err) {
    return toErrorResponse(err)
  }
}

const BOOL = ['csat_enabled', 'auto_assign_enabled', 'catalog_enabled', 'shopify_enabled', 'weekly_report_enabled'] as const
const TEXT: Record<string, number> = {
  csat_question: 300,
  catalog_thumbnail_retailer_id: 100,
  shopify_shop_domain: 200,
  shopify_order_template: 120,
  shopify_shipped_template: 120,
  shopify_delivery_days: 20,
  weekly_report_template: 120,
}
const USER = ['assign_tapmetic_to', 'assign_guardify_to'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** PUT: admins change switches. Unknown fields are ignored. */
export async function PUT(req: Request) {
  try {
    const { accountId } = await requireRole('admin')
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    }
    await assertCanUse(accountId)
    // Turning on the Shopify connection needs a plan with integrations.
    if (body.shopify_enabled === true || (typeof body.shopify_webhook_secret === 'string' && body.shopify_webhook_secret.trim())) {
      await assertFeature(accountId, 'integrations')
    }
    const patch: Record<string, unknown> = {}
    for (const k of BOOL) if (typeof body[k] === 'boolean') patch[k] = body[k]
    for (const [k, max] of Object.entries(TEXT)) {
      if (typeof body[k] === 'string') patch[k] = (body[k] as string).trim().slice(0, max) || null
    }
    for (const k of USER) {
      if (body[k] === null || body[k] === '') patch[k] = null
      else if (typeof body[k] === 'string' && UUID.test(body[k] as string)) patch[k] = body[k]
    }
    if (Array.isArray(body.weekly_report_phones)) {
      patch.weekly_report_phones = (body.weekly_report_phones as unknown[])
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.replace(/[^\d+]/g, ''))
        .filter((p) => /^\+\d{8,15}$/.test(p))
        .slice(0, 5)
    }
    if (typeof body.shopify_webhook_secret === 'string') {
      const secret = body.shopify_webhook_secret.trim()
      patch.shopify_webhook_secret = secret ? encrypt(secret) : null
    }
    // Never allow these not-null text columns to become null.
    for (const k of ['shopify_order_template', 'shopify_shipped_template', 'shopify_delivery_days', 'weekly_report_template']) {
      if (k in patch && patch[k] == null) delete patch[k]
    }

    const db = supabaseAdmin()
    // Brand owners must belong to this account.
    for (const k of USER) {
      if (typeof patch[k] === 'string') {
        const { data } = await db.from('profiles').select('user_id').eq('account_id', accountId).eq('user_id', patch[k]).maybeSingle()
        if (!data) return NextResponse.json({ error: 'That person is not in this workspace' }, { status: 400 })
      }
    }
    const { error } = await db
      .from('growth_settings')
      .upsert({ account_id: accountId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'account_id' })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(publicGrowthSettings(await loadGrowthSettings(db, accountId)))
  } catch (err) {
    return toErrorResponse(err)
  }
}
