'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowRight, Check, FileText } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { RecordPaymentDialog, type PaymentTarget } from '@/components/admin/record-payment-dialog'
import { useCatalog } from '@/components/admin/use-catalog'
import { api, EmptyState, IconTile, Initials, METHOD_LABEL, StatusPill, Tag, timeAgo } from '@/components/saas/ui'

interface Req {
  id: string
  account_id: string
  kind: string
  plan_id: string
  extra_seats: number | null
  ai_addon: boolean
  months: number
  method: string | null
  note: string | null
  created_at: string
  accounts: { name: string } | null
}

interface AccountRow {
  id: string
  name: string
  subscription: { plan_id: string; status: string; current_period_end: string | null; extra_seats: number; ai_addon: boolean } | null
}

/** Open plan / seat / AI requests with approve (record payment) and decline. */
export function PlanRequests({ compact, onChanged }: { compact?: boolean; onChanged?: () => void }) {
  const { plans, seatPrice } = useCatalog()
  const [reqs, setReqs] = useState<Req[] | null>(null)
  const [target, setTarget] = useState<PaymentTarget | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<{ requests: Req[] }>('/api/platform/requests')
      setReqs(r.requests)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load requests')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id

  async function approve(r: Req) {
    try {
      const { accounts } = await api<{ accounts: AccountRow[] }>('/api/platform/accounts')
      const acc = accounts.find((a) => a.id === r.account_id)
      if (!acc?.subscription) throw new Error('Workspace not found')
      setTarget({
        accountId: acc.id,
        accountName: acc.name,
        planId: acc.subscription.plan_id,
        status: acc.subscription.status,
        currentPeriodEnd: acc.subscription.current_period_end,
        extraSeats: acc.subscription.extra_seats ?? 0,
        aiAddon: acc.subscription.ai_addon,
        request: r,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the request')
    }
  }

  async function decline(r: Req) {
    try {
      await api(`/api/platform/requests/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'dismissed' }) })
      toast.success('Request declined')
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update')
    }
  }

  if (!reqs) return null
  if (compact && reqs.length === 0) return null

  return (
    <section className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-card">
      <div className="flex items-center gap-3 px-5 py-4">
        <IconTile icon={FileText} />
        <div className="flex-1">
          <h2 className="text-[15px] font-bold text-foreground">Plan requests</h2>
          <p className="text-xs text-muted-foreground">Clients asking to start or change a plan, add seats or the AI add-on</p>
        </div>
        {reqs.length ? <StatusPill tone="purple">{reqs.length} waiting</StatusPill> : null}
      </div>
      {reqs.length === 0 ? (
        <div className="border-t border-border">
          <EmptyState icon={Check} title="No requests waiting" />
        </div>
      ) : (
        <ul>
          {reqs.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-5 py-3">
              <Initials name={r.accounts?.name ?? '?'} tone="teal" />
              <div className="min-w-[160px] flex-1">
                <Link href={`/admin/clients/${r.account_id}`} className="text-[13.5px] font-semibold text-foreground hover:underline">
                  {r.accounts?.name ?? 'Client'}
                </Link>
                <p className="text-xs text-muted-foreground">{timeAgo(r.created_at)}</p>
              </div>
              <div className="flex min-w-[220px] items-center gap-2 text-[13px]">
                {r.kind === 'seats' ? (
                  <span className="font-semibold text-primary-text">+{r.extra_seats} extra seat{r.extra_seats === 1 ? '' : 's'}</span>
                ) : r.kind === 'ai' ? (
                  <span className="font-semibold text-primary-text">AI add-on</span>
                ) : (
                  <>
                    <Tag>Plan</Tag>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                    <span className="font-semibold text-primary-text">
                      {planName(r.plan_id)} · {r.months} month{r.months > 1 ? 's' : ''}
                    </span>
                  </>
                )}
              </div>
              <span className="min-w-[120px] flex-1 truncate text-[12.5px] text-muted-foreground" title={r.note ?? undefined}>
                {r.method ? METHOD_LABEL[r.method] ?? r.method : ''}
                {r.note ? ` · “${r.note}”` : ''}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="lg" onClick={() => decline(r)}>
                  Decline
                </Button>
                <Button size="lg" onClick={() => approve(r)}>
                  <Check /> Approve & record payment
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <RecordPaymentDialog
        target={target}
        plans={plans}
        seatPrice={seatPrice}
        onClose={() => setTarget(null)}
        onDone={() => {
          setTarget(null)
          void load()
          onChanged?.()
        }}
      />
    </section>
  )
}
