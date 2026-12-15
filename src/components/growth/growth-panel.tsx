'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, ClipboardList, ImageIcon, Loader2, ShoppingBag, Star, Wallet } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { formatDistanceToNowStrict } from 'date-fns'

import { useAuth } from '@/hooks/use-auth'
import { canSendMessages } from '@/lib/auth/roles'
import { createClient } from '@/lib/supabase/client'
import { withinServiceWindow } from '@/lib/growth/window'
import type { OrderAnswers } from '@/lib/growth/order-form'
import { Button } from '@/components/ui/button'
import { ChargeCost } from './charge-cost'

interface AwaitingDeal {
  id: string
  title: string
  value: number | null
  currency: string | null
  updated_at: string | null
  stage: string
}

/**
 * Growth tools for the open chat, shown in the inbox's contact panel:
 * what the chat cost, whether an order is waiting for payment (with a
 * one-click "Mark paid"), the last order-form answers, and buttons to
 * send the order form, the catalog or a rating request.
 */
export function GrowthPanel({
  contactId,
  conversationId,
  lastInboundAt,
}: {
  contactId: string
  conversationId: string | null
  lastInboundAt: string | null
}) {
  const t = useTranslations('Growth.panel')
  const { accountRole } = useAuth()
  const canSend = accountRole ? canSendMessages(accountRole) : false
  const [awaiting, setAwaiting] = useState<AwaitingDeal[]>([])
  const [proofAt, setProofAt] = useState<string | null>(null)
  const [order, setOrder] = useState<{ answers: OrderAnswers; created_at: string } | null>(null)
  const [settings, setSettings] = useState<{ order_flow_id: string | null; catalog_enabled: boolean; csat_enabled: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const windowOpen = withinServiceWindow(lastInboundAt)

  const load = useCallback(async () => {
    const db = createClient()
    const [deals, orders] = await Promise.all([
      db
        .from('deals')
        .select('id, title, value, currency, updated_at, pipeline_stages(name)')
        .eq('contact_id', contactId)
        .order('updated_at', { ascending: false })
        .limit(20),
      db
        .from('order_submissions')
        .select('answers, created_at')
        .eq('contact_id', contactId)
        .order('created_at', { ascending: false })
        .limit(1),
    ])
    const waiting = ((deals.data ?? []) as unknown as (Omit<AwaitingDeal, 'stage'> & { pipeline_stages: { name: string } | null })[])
      .filter((d) => (d.pipeline_stages?.name ?? '').toLowerCase().startsWith('awaiting payment'))
      .map((d) => ({ ...d, stage: d.pipeline_stages?.name ?? '' }))
    setAwaiting(waiting)
    setOrder((orders.data?.[0] as { answers: OrderAnswers; created_at: string } | undefined) ?? null)
    if (waiting.length && conversationId) {
      const { data: img } = await db
        .from('messages')
        .select('created_at')
        .eq('conversation_id', conversationId)
        .eq('sender_type', 'customer')
        .in('content_type', ['image', 'document'])
        .order('created_at', { ascending: false })
        .limit(1)
      const at = img?.[0]?.created_at as string | undefined
      const since = waiting[0].updated_at
      setProofAt(at && (!since || at > since) ? at : null)
    } else {
      setProofAt(null)
    }
  }, [contactId, conversationId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    fetch('/api/growth/settings').then(async (r) => r.ok && setSettings(await r.json()))
  }, [])

  const markPaid = async (dealId: string) => {
    setBusy(dealId)
    try {
      const res = await fetch('/api/growth/mark-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deal_id: dealId }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Failed')
      toast.success(t('markedPaid'))
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const send = async (kind: 'order_form' | 'catalog' | 'rating') => {
    if (!conversationId) return
    setBusy(kind)
    try {
      const res = await fetch('/api/growth/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: conversationId, kind }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Failed')
      toast.success(t(`sent.${kind}`))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const actions = [
    settings?.order_flow_id ? { kind: 'order_form' as const, icon: ClipboardList, label: t('sendOrderForm') } : null,
    settings?.catalog_enabled ? { kind: 'catalog' as const, icon: ShoppingBag, label: t('sendCatalog') } : null,
    { kind: 'rating' as const, icon: Star, label: t('askRating') },
  ].filter((a): a is NonNullable<typeof a> => a !== null)

  return (
    <div className="space-y-3">
      {conversationId ? <ChargeCost conversationId={conversationId} className="px-1" /> : null}

      {awaiting.map((d) => (
        <div key={d.id} className="gi-pop rounded-xl border border-status-warning/40 bg-status-warning/8 p-3">
          <div className="flex items-start gap-2.5">
            <Wallet className="mt-0.5 size-4 shrink-0 text-status-warning" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t('awaiting')}</p>
              <p className="truncate text-xs text-muted-foreground">
                {d.title}
                {d.value != null ? ` · ${d.currency ?? 'USD'} ${Number(d.value).toLocaleString()}` : ''}
                {d.updated_at ? ` · ${formatDistanceToNowStrict(new Date(d.updated_at))}` : ''}
              </p>
              {proofAt ? (
                <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-status-warning">
                  <ImageIcon className="size-3.5" />
                  {t('proof')}
                </p>
              ) : null}
            </div>
          </div>
          {canSend ? (
            <Button size="sm" className="mt-2.5 w-full" onClick={() => markPaid(d.id)} disabled={busy !== null}>
              {busy === d.id ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
              {t('markPaid')}
            </Button>
          ) : null}
        </div>
      ))}

      {order ? (
        <div className="rounded-xl bg-muted p-3 text-xs">
          <p className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold">
            <ClipboardList className="size-3.5 text-primary" />
            {t('lastOrder')}
          </p>
          <p>
            {order.answers.quantity} × {order.answers.card_label}
            {order.answers.total != null ? ` · $${order.answers.total}` : ''}
          </p>
          {[order.answers.full_name, order.answers.job_title, order.answers.company].filter(Boolean).length ? (
            <p className="text-muted-foreground">
              {[order.answers.full_name, order.answers.job_title, order.answers.company].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          {order.answers.notes ? <p className="mt-1 text-muted-foreground">“{order.answers.notes}”</p> : null}
        </div>
      ) : null}

      {canSend && conversationId ? (
        <div className="space-y-1.5">
          <div className="grid gap-1.5">
            {actions.map((a) => (
              <Button
                key={a.kind}
                size="sm"
                variant="outline"
                className="justify-start"
                onClick={() => send(a.kind)}
                disabled={busy !== null || !windowOpen}
              >
                {busy === a.kind ? <Loader2 className="size-3.5 animate-spin" /> : <a.icon className="size-3.5" />}
                {a.label}
              </Button>
            ))}
          </div>
          {!windowOpen ? <p className="px-1 text-[11px] text-muted-foreground">{t('windowClosed')}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
