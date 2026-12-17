import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { loadAccess } from '@/lib/saas/entitlements'
import { SAAS_MODE } from '@/lib/saas/mode'

/**
 * GET /api/billing/status — light check for every page load: plan state
 * (for the trial / renewal banner) and Guardify announcements to show.
 */
export async function GET() {
  try {
    if (!SAAS_MODE) return NextResponse.json({ saas: false, announcements: [] })
    const { accountId } = await requireRole('viewer')
    const access = await loadAccess(accountId)
    const audiences = ['all']
    if (access.state === 'trialing') audiences.push('trial')
    if (access.state === 'active' || access.state === 'grace') audiences.push('paying')

    const now = new Date().toISOString()
    const { data, error } = await supabaseAdmin()
      .from('platform_announcements')
      .select('id, title, body, style, ends_at')
      .eq('published', true)
      .in('audience', audiences)
      .lte('starts_at', now)
      .or(`ends_at.is.null,ends_at.gt.${now}`)
      .order('starts_at', { ascending: false })
      .limit(3)
    if (error) throw error
    return NextResponse.json({
      saas: true,
      access: { state: access.state, canUse: access.canUse, daysLeft: access.daysLeft, endsAt: access.endsAt, planName: access.planName },
      announcements: data ?? [],
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}
