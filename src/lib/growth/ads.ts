import type { ContactReferralSource } from '@/lib/contacts/referral-source'

export interface AdLeadInput {
  id: string
  referral_source: ContactReferralSource | null
  deals?: { value: number | null; pipeline_stages: { name: string } | null }[] | null
}

export interface AdRow {
  key: string
  label: string
  url: string | null
  leads: number
  buyers: number
  revenue: number
}

const BOUGHT = (stage: string) => {
  const n = stage.trim().toLowerCase()
  return n.startsWith('paid') || n.startsWith('won') || n.startsWith('delivered')
}

/**
 * Groups leads by the ad (or post) they came from — WhatsApp sends the
 * ad's id, headline and link with the first message from a
 * click-to-WhatsApp ad. A "buyer" has at least one deal in a Paid, Won
 * or Delivered stage; revenue sums those deals. Sorted by revenue, then leads.
 */
export function adPerformance(leads: AdLeadInput[]): AdRow[] {
  const rows = new Map<string, AdRow>()
  for (const lead of leads) {
    const r = lead.referral_source
    if (!r) continue
    const key = r.source_id || r.headline || r.source_url || 'unknown'
    const label =
      r.headline?.trim() || (r.source_type === 'post' ? 'Facebook/Instagram post' : r.source_id ? `Ad ${r.source_id}` : 'Ad')
    const row = rows.get(key) ?? { key, label, url: r.source_url ?? null, leads: 0, buyers: 0, revenue: 0 }
    row.leads++
    const won = (lead.deals ?? []).filter((d) => BOUGHT(d.pipeline_stages?.name ?? ''))
    if (won.length) {
      row.buyers++
      row.revenue += won.reduce((a, d) => a + Number(d.value ?? 0), 0)
    }
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => b.revenue - a.revenue || b.leads - a.leads)
}
