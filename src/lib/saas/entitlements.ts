/**
 * Server-side plan checks. Every gate is a no-op when SaaS mode is off,
 * so Guardify's own inbox is never limited.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { SAAS_MODE } from './mode'
import {
  computeAccess,
  UNLIMITED_ACCESS,
  type Access,
  type Feature,
  type PlanRow,
  type SubscriptionRow,
} from './access'

/** 402: the plan doesn't include this, or the trial / period is over. */
export class PlanLimitError extends Error {
  readonly status = 402 as const
  readonly code: string
  constructor(message: string, code = 'plan_limit') {
    super(message)
    this.name = 'PlanLimitError'
    this.code = code
  }
}

const FEATURE_MESSAGES: Record<Feature, string> = {
  broadcasts: 'Broadcasts are included in the Business and Enterprise plans.',
  automations: 'Automations are not included in your plan.',
  flows: 'Chatbot menus (flows) are included in the Business and Enterprise plans.',
  api: 'API access and webhooks are included in the Enterprise plan.',
  integrations: 'ERP and CRM integrations are included in the Enterprise plan.',
  ai: 'The AI add-on is not active for this workspace. Ask Guardify to turn it on from Settings › Plan & billing.',
}

const EXPIRED_MESSAGE =
  'Your plan is not active, so the workspace is read-only. Renew from Settings › Plan & billing.'

const cache = new Map<string, { at: number; access: Access }>()
const TTL_MS = 20_000

export function clearAccessCache(accountId?: string) {
  if (accountId) cache.delete(accountId)
  else cache.clear()
}

export async function loadAccess(accountId: string, client?: SupabaseClient): Promise<Access> {
  if (!SAAS_MODE) return UNLIMITED_ACCESS
  const db = client ?? supabaseAdmin()
  const hit = cache.get(accountId)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.access

  const [{ data: sub }, { data: settings }] = await Promise.all([
    db.from('account_subscriptions').select('*').eq('account_id', accountId).maybeSingle(),
    db.from('platform_settings').select('grace_days').eq('id', 1).maybeSingle(),
  ])
  let plan: PlanRow | null = null
  if (sub?.plan_id) {
    const { data } = await db.from('plans').select('*').eq('id', sub.plan_id).maybeSingle()
    plan = (data as PlanRow) ?? null
  }
  const access = computeAccess((sub as SubscriptionRow) ?? null, plan, {
    graceDays: (settings?.grace_days as number | undefined) ?? 5,
  })
  cache.set(accountId, { at: Date.now(), access })
  return access
}

/** Throws unless the workspace may send messages and make changes. */
export async function assertCanUse(accountId: string): Promise<Access> {
  const access = await loadAccess(accountId)
  if (!access.canUse) throw new PlanLimitError(EXPIRED_MESSAGE, 'plan_inactive')
  return access
}

/** Throws unless the plan includes the feature (and the plan is active). */
export async function assertFeature(accountId: string, feature: Feature): Promise<Access> {
  const access = await assertCanUse(accountId)
  if (!access.features[feature]) throw new PlanLimitError(FEATURE_MESSAGES[feature], `feature_${feature}`)
  return access
}

/** Non-throwing check for background work (webhook bots, cron). */
export async function hasFeature(accountId: string, feature: Feature | 'use'): Promise<boolean> {
  if (!SAAS_MODE) return true
  try {
    const access = await loadAccess(accountId)
    return feature === 'use' ? access.canUse : access.features[feature]
  } catch (err) {
    console.error('[saas] access check failed:', err instanceof Error ? err.message : err)
    // Fail closed for paid features, open for basic use so a DB hiccup
    // never silently drops customer conversations.
    return feature === 'use'
  }
}

/** Throws when adding one more member (or invite) would pass the plan's limit. */
export async function assertMemberSlot(accountId: string, client?: SupabaseClient): Promise<void> {
  const access = await assertCanUse(accountId)
  if (access.maxMembers == null) return
  const db = client ?? supabaseAdmin()
  const [{ count: members }, { count: invites }] = await Promise.all([
    db.from('profiles').select('user_id', { count: 'exact', head: true }).eq('account_id', accountId),
    db
      .from('account_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .is('accepted_at', null)
      .gt('expires_at', new Date().toISOString()),
  ])
  if ((members ?? 0) + (invites ?? 0) >= access.maxMembers) {
    throw new PlanLimitError(
      `Your ${access.planName ?? ''} plan includes up to ${access.maxMembers} team members. Upgrade to add more.`.replace('  ', ' '),
      'member_limit',
    )
  }
}
