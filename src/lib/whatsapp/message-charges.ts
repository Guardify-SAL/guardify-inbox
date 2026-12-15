import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * The `pricing` object Meta attaches to `sent` and `delivered`/`read`
 * status webhooks under per-message pricing. `type` is `regular` for
 * billed messages and `free_customer_service` / `free_entry_point` for
 * free ones; `category` is the rate that applied. `cost` only appears
 * for some traffic (e.g. Marketing Messages API max-price).
 */
export interface StatusPricing {
  billable?: boolean
  pricing_model?: string
  category?: string
  type?: string
  cost?: { amount?: number; currency?: string }
}

export interface ChargeRow {
  whatsapp_message_id: string
  account_id: string
  conversation_id: string | null
  broadcast_id: string | null
  pricing_category: string | null
  pricing_type: string | null
  billable: boolean | null
  cost_amount: number | null
  cost_currency: string | null
}

/** Normalises Meta's pricing object; null when there is nothing to record. */
export function parseStatusPricing(raw: unknown): Omit<
  ChargeRow,
  'whatsapp_message_id' | 'account_id' | 'conversation_id' | 'broadcast_id'
> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const p = raw as StatusPricing
  const category = typeof p.category === 'string' && p.category ? p.category.toLowerCase().slice(0, 64) : null
  const type = typeof p.type === 'string' && p.type ? p.type.toLowerCase().slice(0, 64) : null
  if (!category && !type && typeof p.billable !== 'boolean') return null
  const billable = type ? type === 'regular' : typeof p.billable === 'boolean' ? p.billable : null
  const amount = typeof p.cost?.amount === 'number' && Number.isFinite(p.cost.amount) ? p.cost.amount : null
  const currency = typeof p.cost?.currency === 'string' ? p.cost.currency.slice(0, 8).toUpperCase() : null
  return {
    pricing_category: category,
    pricing_type: type,
    billable,
    cost_amount: amount,
    cost_currency: amount != null ? currency : null,
  }
}

/**
 * Records what Meta billed for one outbound message. Best-effort: a
 * failure here is logged and never breaks status processing. Idempotent
 * (keyed on the WhatsApp message id), so the sent + delivered webhooks
 * that both carry pricing just refresh the same row.
 */
export async function recordMessageCharge(
  db: SupabaseClient,
  args: { accountId: string; wamid: string; pricing: unknown },
): Promise<boolean> {
  const parsed = parseStatusPricing(args.pricing)
  if (!parsed || !args.wamid) return false
  try {
    const [msg, recipient] = await Promise.all([
      db
        .from('messages')
        .select('conversation_id, conversations!inner(account_id)')
        .eq('message_id', args.wamid)
        .eq('conversations.account_id', args.accountId)
        .limit(1),
      db
        .from('broadcast_recipients')
        .select('broadcast_id, broadcasts!inner(account_id)')
        .eq('whatsapp_message_id', args.wamid)
        .eq('broadcasts.account_id', args.accountId)
        .limit(1),
    ])
    const row: ChargeRow = {
      whatsapp_message_id: args.wamid,
      account_id: args.accountId,
      conversation_id: (msg.data?.[0] as { conversation_id?: string } | undefined)?.conversation_id ?? null,
      broadcast_id: (recipient.data?.[0] as { broadcast_id?: string } | undefined)?.broadcast_id ?? null,
      ...parsed,
    }
    const { error } = await db.from('message_charges').upsert(row, { onConflict: 'whatsapp_message_id' })
    if (error) {
      console.error('[message-charges] upsert failed:', error.message)
      return false
    }
    return true
  } catch (err) {
    console.error('[message-charges] failed:', err instanceof Error ? err.message : err)
    return false
  }
}

export interface ChargeSummary {
  paid: number
  free: number
  /** Total in the account currency: Meta's own amounts where given, else paid × category rate. */
  cost: number
  /** True when every billed message had a known rate or amount. */
  complete: boolean
}

/** Adds up charge rows for one chat or broadcast. */
export function summarizeCharges(
  rows: Pick<ChargeRow, 'pricing_category' | 'pricing_type' | 'billable' | 'cost_amount'>[],
  rates: Partial<Record<'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE', { rate: number }>>,
): ChargeSummary {
  let paid = 0
  let free = 0
  let cost = 0
  let complete = true
  for (const r of rows) {
    const billed = r.pricing_type ? r.pricing_type === 'regular' : r.billable === true
    if (!billed) {
      free++
      continue
    }
    paid++
    if (r.cost_amount != null) {
      cost += r.cost_amount
      continue
    }
    const cat = (r.pricing_category ?? '').toLowerCase()
    const key = cat.startsWith('marketing')
      ? 'MARKETING'
      : cat === 'utility'
        ? 'UTILITY'
        : cat.startsWith('authentication')
          ? 'AUTHENTICATION'
          : cat === 'service'
            ? 'SERVICE'
            : null
    const rate = key ? rates[key]?.rate : undefined
    if (rate == null) complete = false
    else cost += rate
  }
  return { paid, free, cost: Math.round(cost * 1e6) / 1e6, complete }
}
