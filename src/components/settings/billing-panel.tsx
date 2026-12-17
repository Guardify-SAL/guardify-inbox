'use client'

// Settings › Plan & billing (inbox.guardify.cloud only).
// Shows the plan, trial / renewal state, seat use and the plans. Payment is
// manual: the workspace admin sends a request, pays by Whish / OMT / bank /
// cash, and Guardify activates the plan from the admin console.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Check, CreditCard, FileText, Loader2, Plus, Shield, Sparkles, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import {
  ACCESS_LABEL,
  api,
  DataTable,
  Field,
  fmtDate,
  IconTile,
  METHOD_LABEL,
  money,
  NativeSelect,
  Panel,
  PanelHead,
  Progress,
  StatusPill,
} from '@/components/saas/ui'
import type { Access, PlanRow } from '@/lib/saas/access'
import { cn } from '@/lib/utils'

interface BillingData {
  saas: boolean
  access: Access
  subscription: {
    plan_id: string
    status: string
    trial_ends_at: string | null
    current_period_end: string | null
    ai_addon: boolean
    custom_price: number | string | null
    extra_seats: number
  } | null
  plans: PlanRow[]
  settings: {
    ai_addon_price: number | string
    ai_addon_note: string
    payment_instructions: string
    support_email: string | null
    support_whatsapp: string | null
    extra_seat_price: number | string
    payment_methods: string[]
  } | null
  seats: { used: number; members: number; pendingInvites: number; limit: number | null }
  payments: {
    id: string
    plan_id: string | null
    amount: number | string
    currency: string
    method: string
    reference: string | null
    months: number
    period_start: string
    period_end: string
    created_at: string
  }[]
  requests: {
    id: string
    kind: string
    plan_id: string
    extra_seats: number | null
    ai_addon: boolean
    months: number
    method: string | null
    status: string
    created_at: string
  }[]
  canManage: boolean
  platformAdmin: boolean
}

type RequestDraft =
  | { kind: 'plan'; planId: string }
  | { kind: 'seats' }
  | { kind: 'ai' }

export function BillingPanel() {
  const [data, setData] = useState<BillingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<RequestDraft | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await api<BillingData>('/api/billing'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load billing')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }
  if (!data?.saas || !data.access) return null

  const { access, subscription, plans, settings, seats, canManage } = data
  const state = ACCESS_LABEL[access.state] ?? ACCESS_LABEL.expired
  const trialTotal = 14
  const openRequests = data.requests.filter((r) => r.status === 'open')
  const seatFrac = seats.limit ? seats.used / seats.limit : 0
  const methods = (settings?.payment_methods ?? []).map((m) => METHOD_LABEL[m] ?? m)

  let headline: string
  if (access.state === 'trialing') {
    headline = `${access.daysLeft} day${access.daysLeft === 1 ? '' : 's'} left · trial ends ${fmtDate(access.endsAt, { weekday: 'long', day: 'numeric', month: 'long' })}`
  } else if (access.state === 'active') {
    headline = `Paid until ${fmtDate(access.endsAt, { day: 'numeric', month: 'long', year: 'numeric' })}`
  } else if (access.state === 'grace') {
    headline = `Payment overdue since ${fmtDate(access.endsAt)}. Renew now to keep sending.`
  } else if (access.state === 'suspended') {
    headline = 'Your workspace is paused. Contact Guardify to turn it back on.'
  } else {
    headline = 'Your plan is not active. Your data is safe; choose a plan to send messages again.'
  }

  return (
    <div className="flex flex-col gap-5">
      {data.platformAdmin ? (
        <div className="flex items-center gap-3 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-text">
          <Shield className="size-4 shrink-0" />
          <span className="flex-1">You are Guardify staff. Manage every client from the admin console.</span>
          <Link href="/admin" className="font-semibold underline-offset-2 hover:underline">
            Open admin console
          </Link>
        </div>
      ) : null}

      <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <IconTile icon={Sparkles} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[19px] font-bold text-foreground">{access.planName ?? 'No plan'} plan</h2>
            <StatusPill tone={state.tone}>{access.state === 'trialing' ? 'Free trial' : state.label}</StatusPill>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">{headline}</p>
          {access.state === 'trialing' && access.daysLeft != null ? (
            <div className="mt-2.5 max-w-md">
              <Progress value={1 - access.daysLeft / Math.max(trialTotal, access.daysLeft)} label="Trial used" />
            </div>
          ) : null}
        </div>
        {canManage ? (
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <Button
              size="lg"
              className="px-4"
              onClick={() => document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' })}
            >
              {access.state === 'active' ? 'Renew or change plan' : 'Choose a plan'}
            </Button>
            {access.state === 'trialing' ? <span className="text-[11.5px] text-muted-foreground">No card needed</span> : null}
          </div>
        ) : null}
      </Panel>

      {openRequests.length ? (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-card-2 px-4 py-3 text-sm">
          <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="flex-1">
            <p className="font-semibold text-foreground">Request sent to Guardify</p>
            <p className="text-muted-foreground">
              {openRequests.map((r) => describeRequest(r, plans)).join(' · ')}. We activate it within one working day of
              receiving your payment.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Panel className="p-[18px]">
          <div className="flex items-center gap-2">
            <IconTile icon={Users} size="sm" />
            <span className="text-[13px] font-medium text-muted-foreground">Team seats</span>
          </div>
          <div className="mt-2.5 text-[22px] font-bold text-foreground">
            {seats.used} of {seats.limit ?? 'unlimited'}
          </div>
          {seats.limit ? (
            <div className="mt-2">
              <Progress value={seatFrac} tone={seatFrac >= 1 ? 'amber' : 'purple'} label="Seats used" />
            </div>
          ) : null}
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {seats.pendingInvites ? `${seats.pendingInvites} pending invite${seats.pendingInvites > 1 ? 's' : ''} · ` : ''}
              {subscription?.extra_seats ? `${subscription.extra_seats} extra` : 'Invites count as seats'}
            </span>
            {canManage && seats.limit ? (
              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setDraft({ kind: 'seats' })}>
                Add seats
              </button>
            ) : null}
          </div>
        </Panel>
        <Panel className="p-[18px]">
          <div className="flex items-center gap-2">
            <IconTile icon={CreditCard} size="sm" />
            <span className="text-[13px] font-medium text-muted-foreground">Monthly price</span>
          </div>
          <div className="mt-2.5 text-[22px] font-bold text-foreground">
            {subscription?.custom_price != null
              ? money(subscription.custom_price)
              : (() => {
                  const plan = plans.find((p) => p.id === subscription?.plan_id)
                  if (!plan || plan.price_monthly == null) return 'Custom'
                  return money(Number(plan.price_monthly) + (subscription?.extra_seats ?? 0) * Number(settings?.extra_seat_price ?? 0))
                })()}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {access.state === 'trialing' ? 'Starts after your trial, when you choose a plan' : 'Plus WhatsApp fees charged by Meta'}
          </p>
        </Panel>
        <Panel className="p-[18px]">
          <div className="flex items-center gap-2">
            <IconTile icon={Sparkles} size="sm" />
            <span className="text-[13px] font-medium text-muted-foreground">AI add-on</span>
          </div>
          <div className="mt-2.5 text-[22px] font-bold text-foreground">{subscription?.ai_addon ? 'On' : 'Off'}</div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Billed by your AI provider</span>
            {canManage && !subscription?.ai_addon ? (
              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setDraft({ kind: 'ai' })}>
                Turn on
              </button>
            ) : null}
          </div>
        </Panel>
      </div>

      <div id="plans" className="grid scroll-mt-6 gap-4 lg:grid-cols-3">
        {plans.map((p) => {
          const current = p.id === subscription?.plan_id
          return (
            <Panel key={p.id} className={cn('flex flex-col gap-3', current && 'border-2 border-primary')}>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-bold text-foreground">{p.name}</h3>
                {current ? <StatusPill tone="purple">{access.state === 'trialing' ? 'Your trial' : 'Current'}</StatusPill> : null}
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-[28px] font-bold tracking-tight text-foreground">
                  {p.price_monthly == null ? 'Custom' : money(p.price_monthly, p.currency)}
                </span>
                {p.price_monthly != null ? <span className="text-[13px] text-muted-foreground">/ month</span> : null}
              </div>
              {p.tagline ? <p className="text-[13px] text-muted-foreground">{p.tagline}</p> : null}
              <ul className="flex flex-1 flex-col gap-2">
                <li className="flex items-start gap-2 text-[13px] text-foreground/85">
                  <Check className="mt-0.5 size-[15px] shrink-0 text-emerald-600" strokeWidth={2.4} />
                  {p.max_members == null ? 'Unlimited team members' : `${p.max_members} team members`}
                </li>
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-[13px] text-foreground/85">
                    <Check className="mt-0.5 size-[15px] shrink-0 text-emerald-600" strokeWidth={2.4} />
                    {f}
                  </li>
                ))}
              </ul>
              {canManage ? (
                <Button
                  variant={current ? 'default' : 'outline'}
                  size="lg"
                  className="mt-1 w-full"
                  onClick={() => setDraft({ kind: 'plan', planId: p.id })}
                >
                  {p.price_monthly == null ? 'Talk to us' : current && access.state === 'active' ? 'Renew' : `Choose ${p.name}`}
                </Button>
              ) : null}
            </Panel>
          )
        })}
      </div>
      {!canManage ? (
        <p className="text-sm text-muted-foreground">Only the workspace owner or an admin can change the plan.</p>
      ) : null}

      <Panel className="flex flex-col gap-3 bg-card-2 sm:flex-row sm:items-start">
        <IconTile icon={CreditCard} />
        <div className="flex-1">
          <p className="text-[13.5px] font-semibold text-foreground">How you pay</p>
          <p className="mt-1 text-[12.5px] whitespace-pre-line text-muted-foreground">{settings?.payment_instructions}</p>
          <p className="mt-2 text-[12.5px] text-muted-foreground">
            Accepted: {methods.join(', ') || 'bank transfer'}. Extra seats are {money(settings?.extra_seat_price ?? 9)} per month
            each.
            {settings?.support_whatsapp ? ` Questions? WhatsApp ${settings.support_whatsapp}.` : ''}
          </p>
        </div>
      </Panel>

      {canManage && data.payments.length ? (
        <section aria-labelledby="payments-title">
          <PanelHead title={<span id="payments-title">Payment history</span>} />
          <DataTable head={['Date', 'Amount', 'Method', 'Reference', 'Period']}>
            {data.payments.map((p) => (
              <tr key={p.id}>
                <td>{fmtDate(p.created_at)}</td>
                <td className="font-semibold">{money(p.amount, p.currency)}</td>
                <td>{METHOD_LABEL[p.method] ?? p.method}</td>
                <td className="text-muted-foreground">{p.reference ?? '—'}</td>
                <td className="text-muted-foreground">
                  {fmtDate(p.period_start, { day: 'numeric', month: 'short' })} – {fmtDate(p.period_end)}
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      ) : null}

      <RequestDialog
        draft={draft}
        data={data}
        onClose={() => setDraft(null)}
        onSent={() => {
          setDraft(null)
          void load()
        }}
      />
    </div>
  )
}

function describeRequest(r: BillingData['requests'][number], plans: PlanRow[]) {
  if (r.kind === 'seats') return `${r.extra_seats} extra seat${r.extra_seats === 1 ? '' : 's'}`
  if (r.kind === 'ai') return 'AI add-on'
  const plan = plans.find((p) => p.id === r.plan_id)?.name ?? r.plan_id
  return `${plan}, ${r.months} month${r.months > 1 ? 's' : ''}`
}

function RequestDialog({
  draft,
  data,
  onClose,
  onSent,
}: {
  draft: RequestDraft | null
  data: BillingData
  onClose: () => void
  onSent: () => void
}) {
  const [months, setMonths] = useState(1)
  const [seats, setSeats] = useState(1)
  const [method, setMethod] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (draft) {
      setMonths(1)
      setSeats(1)
      setMethod(data.settings?.payment_methods?.[0] ?? 'bank')
      setNote('')
    }
  }, [draft, data.settings])

  const plan = draft?.kind === 'plan' ? data.plans.find((p) => p.id === draft.planId) : null
  const custom = plan ? plan.price_monthly == null : false
  const seatPrice = Number(data.settings?.extra_seat_price ?? 9)
  const total =
    draft?.kind === 'plan' && plan && plan.price_monthly != null
      ? (Number(plan.price_monthly) + (data.subscription?.extra_seats ?? 0) * seatPrice) * months
      : draft?.kind === 'seats'
        ? seats * seatPrice
        : null

  const title =
    draft?.kind === 'seats' ? 'Add team seats' : draft?.kind === 'ai' ? 'Turn on the AI add-on' : custom ? `Talk to us about ${plan?.name}` : `Choose ${plan?.name ?? 'a plan'}`

  async function send() {
    if (!draft) return
    setSending(true)
    try {
      await api('/api/billing/request', {
        method: 'POST',
        body: JSON.stringify({
          kind: draft.kind,
          plan_id: draft.kind === 'plan' ? draft.planId : undefined,
          months,
          extra_seats: draft.kind === 'seats' ? seats : undefined,
          method: method || undefined,
          note: note || undefined,
        }),
      })
      toast.success('Request sent. Guardify will send you the payment details.')
      onSent()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the request')
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {draft?.kind === 'ai'
              ? data.settings?.ai_addon_note
              : custom
                ? 'Tell us what you need and we will prepare a price for your company.'
                : 'Send the request, then pay with the method you choose. We activate it as soon as we confirm the payment.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {draft?.kind === 'plan' && !custom ? (
            <Field label="How many months" htmlFor="req-months">
              <NativeSelect id="req-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                {[1, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {m} month{m > 1 ? 's' : ''}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          {draft?.kind === 'seats' ? (
            <Field label="Extra seats" htmlFor="req-seats" hint={`${money(seatPrice)} per seat per month`}>
              <NativeSelect id="req-seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 10, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          {!custom ? (
            <Field label="I will pay with" htmlFor="req-method">
              <NativeSelect id="req-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                {(data.settings?.payment_methods ?? ['bank']).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m] ?? m}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          <Field label="Note (optional)" htmlFor="req-note">
            <Textarea
              id="req-note"
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              placeholder={custom ? 'Team size, branches, systems to connect…' : 'Anything we should know'}
              rows={3}
            />
          </Field>
          {total != null ? (
            <div className="flex items-center justify-between rounded-xl bg-primary-soft px-4 py-3 text-sm">
              <span className="font-medium text-primary-text">{draft?.kind === 'seats' ? 'Added each month' : 'To pay'}</span>
              <span className="text-lg font-bold text-primary-text">{money(total)}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button size="lg" onClick={send} disabled={sending}>
            {sending ? <Loader2 className="animate-spin" /> : <Plus />}
            Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
