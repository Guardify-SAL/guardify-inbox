import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { hasMinRole } from '@/lib/auth/roles'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { clearAccessCache, loadAccess } from '@/lib/saas/entitlements'
import { SAAS_MODE } from '@/lib/saas/mode'
import { isPlatformAdmin } from '@/lib/saas/platform-admin'
import { createClient } from '@/lib/supabase/server'

/**
 * GET /api/billing — the workspace's plan, trial / renewal state, the
 * public plans, payment instructions and (for admins) payment history.
 * Never returns Guardify's internal notes.
 */
export async function GET() {
  try {
    const { accountId, role } = await requireRole('viewer')
    if (!SAAS_MODE) return NextResponse.json({ saas: false })

    clearAccessCache(accountId)
    const db = supabaseAdmin()
    const [access, subRes, plansRes, settingsRes, membersRes, invitesRes] = await Promise.all([
      loadAccess(accountId, db),
      db
        .from('account_subscriptions')
        .select('plan_id, status, trial_ends_at, current_period_end, ai_addon, custom_price, extra_seats')
        .eq('account_id', accountId)
        .maybeSingle(),
      db.from('plans').select('*').eq('is_public', true).order('sort_order'),
      db
        .from('platform_settings')
        .select('ai_addon_price, ai_addon_note, payment_instructions, support_email, support_whatsapp, grace_days, extra_seat_price, payment_methods, support_reply_hours')
        .eq('id', 1)
        .maybeSingle(),
      db.from('profiles').select('user_id', { count: 'exact', head: true }).eq('account_id', accountId),
      db
        .from('account_invitations')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId)
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString()),
    ])

    const isAdmin = hasMinRole(role, 'admin')
    let payments: unknown[] = []
    let requests: unknown[] = []
    if (isAdmin) {
      const [p, r] = await Promise.all([
        db
          .from('payment_records')
          .select('id, plan_id, amount, currency, method, reference, months, period_start, period_end, created_at')
          .eq('account_id', accountId)
          .order('created_at', { ascending: false })
          .limit(24),
        db
          .from('upgrade_requests')
          .select('id, kind, plan_id, ai_addon, extra_seats, months, method, note, status, created_at')
          .eq('account_id', accountId)
          .order('created_at', { ascending: false })
          .limit(10),
      ])
      payments = p.data ?? []
      requests = r.data ?? []
    }

    // Lets the UI show the link to the Guardify admin panel.
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const platformAdmin = user ? await isPlatformAdmin(user.id) : false

    return NextResponse.json({
      saas: true,
      access,
      subscription: subRes.data ?? null,
      plans: plansRes.data ?? [],
      settings: settingsRes.data ?? null,
      seats: {
        used: (membersRes.count ?? 0) + (invitesRes.count ?? 0),
        members: membersRes.count ?? 0,
        pendingInvites: invitesRes.count ?? 0,
        limit: access.maxMembers,
      },
      payments,
      requests,
      canManage: isAdmin,
      platformAdmin,
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}
