import type { SupabaseClient } from '@supabase/supabase-js'

/** Per-account switches for the growth features (table growth_settings, migration 070). */
export interface GrowthSettings {
  account_id: string
  csat_enabled: boolean
  csat_question: string | null
  auto_assign_enabled: boolean
  assign_tapmetic_to: string | null
  assign_guardify_to: string | null
  order_flow_id: string | null
  order_flow_published_at: string | null
  catalog_enabled: boolean
  catalog_thumbnail_retailer_id: string | null
  shopify_enabled: boolean
  shopify_shop_domain: string | null
  /** Encrypted; never sent to the browser. */
  shopify_webhook_secret: string | null
  shopify_order_template: string
  shopify_shipped_template: string
  shopify_delivery_days: string
  weekly_report_enabled: boolean
  weekly_report_phones: string[]
  weekly_report_template: string
  weekly_report_last_sent_at: string | null
}

export function defaultGrowthSettings(accountId: string): GrowthSettings {
  return {
    account_id: accountId,
    csat_enabled: false,
    csat_question: null,
    auto_assign_enabled: false,
    assign_tapmetic_to: null,
    assign_guardify_to: null,
    order_flow_id: null,
    order_flow_published_at: null,
    catalog_enabled: false,
    catalog_thumbnail_retailer_id: null,
    shopify_enabled: false,
    shopify_shop_domain: null,
    shopify_webhook_secret: null,
    shopify_order_template: 'tm_order_confirmed',
    shopify_shipped_template: 'tm_card_shipped',
    shopify_delivery_days: '2-3',
    weekly_report_enabled: false,
    weekly_report_phones: [],
    weekly_report_template: 'gi_weekly_report',
    weekly_report_last_sent_at: null,
  }
}

/**
 * Loads the account's growth settings, falling back to "everything off"
 * when there is no row yet or the table doesn't exist (e.g. before
 * migration 070 is applied). Never throws.
 */
export async function loadGrowthSettings(db: SupabaseClient, accountId: string): Promise<GrowthSettings> {
  try {
    const { data, error } = await db.from('growth_settings').select('*').eq('account_id', accountId).maybeSingle()
    if (error || !data) return defaultGrowthSettings(accountId)
    return { ...defaultGrowthSettings(accountId), ...(data as Partial<GrowthSettings>) }
  } catch {
    return defaultGrowthSettings(accountId)
  }
}

/** What the browser may see (secret replaced by a has-secret flag). */
export function publicGrowthSettings(s: GrowthSettings) {
  const { shopify_webhook_secret, ...rest } = s
  return { ...rest, shopify_has_secret: Boolean(shopify_webhook_secret) }
}
export type PublicGrowthSettings = ReturnType<typeof publicGrowthSettings>
