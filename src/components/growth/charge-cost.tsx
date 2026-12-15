'use client'

import { useEffect, useState } from 'react'
import { Receipt } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import { createClient } from '@/lib/supabase/client'
import { summarizeCharges } from '@/lib/whatsapp/message-charges'
import { formatMoney, useWhatsAppCosts } from '@/hooks/use-whatsapp-costs'
import { cn } from '@/lib/utils'

type ChargeRows = Parameters<typeof summarizeCharges>[0]

/**
 * What one chat or one broadcast has cost in WhatsApp fees, from the
 * per-message charges Meta reports in status webhooks. Admin/owner
 * only (RLS on message_charges); renders nothing for other roles or
 * before any charge is recorded.
 */
export function ChargeCost({
  conversationId,
  broadcastId,
  className,
  variant = 'inline',
}: {
  conversationId?: string
  broadcastId?: string
  className?: string
  variant?: 'inline' | 'card'
}) {
  const t = useTranslations('Growth.charges')
  const locale = useLocale()
  const costs = useWhatsAppCosts(30)
  const key = conversationId ?? broadcastId ?? ''
  const [loaded, setLoaded] = useState<{ key: string; rows: ChargeRows } | null>(null)

  useEffect(() => {
    if (!key) return
    let cancelled = false
    const base = createClient()
      .from('message_charges')
      .select('pricing_category, pricing_type, billable, cost_amount')
      .limit(5000)
    const q = conversationId ? base.eq('conversation_id', conversationId) : base.eq('broadcast_id', broadcastId!)
    q.then(({ data, error }) => {
      if (!cancelled) setLoaded({ key, rows: error ? [] : ((data ?? []) as ChargeRows) })
    })
    return () => {
      cancelled = true
    }
  }, [key, conversationId, broadcastId])

  const rows = loaded?.key === key ? loaded.rows : null
  if (!rows || rows.length === 0 || costs.status !== 'ok') return null
  const s = summarizeCharges(rows, costs.data.rates)
  const money = formatMoney(s.cost, costs.data.currency, locale)
  const amount = s.complete ? money : t('atLeast', { cost: money })

  if (variant === 'card') {
    return (
      <div className={cn('gi-fade-in rounded-2xl border border-border bg-card p-4 shadow-card', className)}>
        <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Receipt className="size-3.5 text-primary" />
          {t('title')}
        </p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{amount}</p>
        <p className="text-xs text-muted-foreground">{t('counts', { paid: s.paid, free: s.free })}</p>
      </div>
    )
  }
  return (
    <div className={cn('gi-fade-in flex items-center gap-2 text-sm', className)}>
      <Receipt className="size-4 text-muted-foreground" />
      <span>
        <span className="font-semibold tabular-nums">{amount}</span>
        <span className="ml-1.5 text-xs text-muted-foreground">{t('counts', { paid: s.paid, free: s.free })}</span>
      </span>
    </div>
  )
}
