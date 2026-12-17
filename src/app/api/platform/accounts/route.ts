import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { fetchAll } from '@/lib/saas/fetch-all'
import { computeAccess, type PlanRow, type SubscriptionRow } from '@/lib/saas/access'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

/** GET /api/platform/accounts — every client workspace with its plan state. */
export async function GET() {
  try {
    await requirePlatformAdmin()
    const db = supabaseAdmin()
    const [accounts, subRows, planRes, profRows, cfgRows, settingsRes, reqRows] = await Promise.all([
      fetchAll<{ id: string; name: string; owner_user_id: string; created_at: string }>((f, t) =>
        db.from('accounts').select('id, name, owner_user_id, created_at').order('created_at', { ascending: false }).range(f, t),
      ),
      fetchAll<Record<string, unknown>>((f, t) => db.from('account_subscriptions').select('*').order('account_id').range(f, t)),
      db.from('plans').select('*'),
      fetchAll<{ user_id: string; account_id: string; full_name: string; email: string }>((f, t) =>
        db.from('profiles').select('user_id, account_id, full_name, email').order('user_id').range(f, t),
      ),
      fetchAll<{ account_id: string; display_phone_number: string | null }>((f, t) =>
        db.from('whatsapp_config').select('account_id, display_phone_number').order('account_id').range(f, t),
      ),
      db.from('platform_settings').select('grace_days').eq('id', 1).maybeSingle(),
      fetchAll<{ account_id: string }>((f, t) => db.from('upgrade_requests').select('account_id').eq('status', 'open').order('id').range(f, t)),
    ])
    const accRes = { data: accounts }
    const subRes = { data: subRows }
    const profRes = { data: profRows }
    const cfgRes = { data: cfgRows }
    const reqRes = { data: reqRows }

    const plans = new Map((planRes.data ?? []).map((p) => [p.id as string, p as PlanRow]))
    const subs = new Map((subRes.data ?? []).map((s) => [s.account_id as string, s as unknown as SubscriptionRow & { admin_notes: string | null }]))
    const graceDays = (settingsRes.data?.grace_days as number | undefined) ?? 5
    const members = new Map<string, number>()
    const owners = new Map<string, { full_name: string; email: string }>()
    for (const p of profRes.data ?? []) {
      members.set(p.account_id, (members.get(p.account_id) ?? 0) + 1)
    }
    const accountOwner = new Map((accRes.data ?? []).map((a) => [a.id as string, a.owner_user_id as string]))
    for (const p of profRes.data ?? []) {
      if (accountOwner.get(p.account_id) === p.user_id) owners.set(p.account_id, { full_name: p.full_name, email: p.email })
    }
    const phones = new Map<string, string | null>()
    for (const c of cfgRes.data ?? []) phones.set(c.account_id, (c.display_phone_number as string | null) ?? 'connected')
    const openRequests = new Map<string, number>()
    for (const r of reqRes.data ?? []) openRequests.set(r.account_id, (openRequests.get(r.account_id) ?? 0) + 1)

    const rows = (accRes.data ?? []).map((a) => {
      const sub = subs.get(a.id) ?? null
      const plan = sub ? plans.get(sub.plan_id) ?? null : null
      return {
        id: a.id,
        name: a.name,
        created_at: a.created_at,
        owner: owners.get(a.id) ?? null,
        members: members.get(a.id) ?? 0,
        whatsapp: phones.has(a.id) ? phones.get(a.id) : null,
        open_requests: openRequests.get(a.id) ?? 0,
        subscription: sub,
        access: computeAccess(sub, plan, { graceDays }),
      }
    })
    return NextResponse.json({ accounts: rows })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
