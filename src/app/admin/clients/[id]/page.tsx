'use client'

import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ChevronLeft, CreditCard, Loader2, Pause, Play, Save } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { RecordPaymentDialog, type PaymentTarget } from '@/components/admin/record-payment-dialog'
import { useCatalog } from '@/components/admin/use-catalog'
import {
  ACCESS_LABEL,
  api,
  DataTable,
  Field,
  fmtDate,
  fmtDateTime,
  Initials,
  METHOD_LABEL,
  money,
  NativeSelect,
  Panel,
  PanelHead,
  Progress,
  StatusPill,
  TICKET_STATUS_LABEL,
  timeAgo,
} from '@/components/saas/ui'

interface Detail {
  account: { id: string; name: string; owner_user_id: string; created_at: string }
  subscription: {
    plan_id: string
    status: string
    trial_ends_at: string | null
    current_period_end: string | null
    ai_addon: boolean
    custom_price: number | string | null
    extra_seats: number
    admin_notes: string | null
  } | null
  plan: { name: string; price_monthly: number | string | null } | null
  access: { state: string; maxMembers: number | null; daysLeft: number | null; endsAt: string | null }
  monthlyPrice: number | null
  payments: { id: string; amount: number | string; currency: string; method: string; reference: string | null; period_start: string; period_end: string; created_at: string }[]
  members: { user_id: string; full_name: string; email: string; account_role: string }[]
  tickets: { id: string; number: number; subject: string; status: string; last_message_at: string }[]
  whatsapp: string | null
  usage: { messages30d: number; billable30d: number }
}

interface AuditRow {
  id: number
  created_at: string
  actor: string
  summary: string
}

export default function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { plans, seatPrice } = useCatalog()
  const [d, setD] = useState<Detail | null>(null)
  const [missing, setMissing] = useState(false)
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [form, setForm] = useState({ plan_id: '', custom_price: '', extra_seats: '0', ai_addon: false, extend: '0', notes: '' })
  const [saving, setSaving] = useState(false)
  const [pay, setPay] = useState<PaymentTarget | null>(null)
  const [confirmStatus, setConfirmStatus] = useState<'suspended' | 'active' | null>(null)

  const load = useCallback(async () => {
    try {
      const det = await api<Detail>(`/api/platform/accounts/${id}`)
      setD(det)
      const s = det.subscription
      setForm({
        plan_id: s?.plan_id ?? '',
        custom_price: s?.custom_price != null ? String(s.custom_price) : '',
        extra_seats: String(s?.extra_seats ?? 0),
        ai_addon: !!s?.ai_addon,
        extend: '0',
        notes: s?.admin_notes ?? '',
      })
      const a = await api<{ entries: AuditRow[] }>(`/api/platform/audit?account=${id}`)
      setAudit(a.entries.slice(0, 8))
    } catch {
      setMissing(true)
    }
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  if (missing) {
    return (
      <div className="py-16 text-center">
        <p className="font-semibold">Client not found</p>
        <Link href="/admin/clients" className="text-sm text-primary hover:underline">
          Back to clients
        </Link>
      </div>
    )
  }
  if (!d) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }

  const st = ACCESS_LABEL[d.access.state] ?? ACCESS_LABEL.expired
  const owner = d.members.find((m) => m.user_id === d.account.owner_user_id)
  const sub = d.subscription
  const paused = sub?.status === 'suspended' || sub?.status === 'canceled'

  async function save() {
    if (!sub) return
    const patch: Record<string, unknown> = {}
    if (form.plan_id !== sub.plan_id) patch.plan_id = form.plan_id
    const cp = form.custom_price.trim() === '' ? null : Number(form.custom_price)
    if (cp !== (sub.custom_price == null ? null : Number(sub.custom_price))) patch.custom_price = cp
    if (Number(form.extra_seats) !== (sub.extra_seats ?? 0)) patch.extra_seats = Number(form.extra_seats)
    if (form.ai_addon !== sub.ai_addon) patch.ai_addon = form.ai_addon
    if (Number(form.extend) > 0) patch.extend_trial_days = Number(form.extend)
    if ((form.notes || null) !== (sub.admin_notes || null)) patch.admin_notes = form.notes
    if (!Object.keys(patch).length) {
      toast.message('Nothing changed')
      return
    }
    setSaving(true)
    try {
      await api(`/api/platform/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      toast.success('Saved')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  async function setStatus(status: 'suspended' | 'active') {
    try {
      const body: Record<string, unknown> = { status }
      // Reactivating a workspace whose paid period ended puts it back on trial
      // rules (no free paid time is granted by accident).
      if (status === 'active' && (!sub?.current_period_end || new Date(sub.current_period_end) < new Date())) {
        body.status = 'trialing'
        body.extend_trial_days = 7
      }
      await api(`/api/platform/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
      toast.success(status === 'suspended' ? 'Workspace suspended' : 'Workspace turned back on')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update')
    } finally {
      setConfirmStatus(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/clients" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
          <ChevronLeft className="size-4" /> Clients
        </Link>
        <div className="flex-1" />
        {paused ? (
          <Button variant="outline" size="lg" onClick={() => setConfirmStatus('active')}>
            <Play /> Turn back on
          </Button>
        ) : (
          <Button variant="destructive" size="lg" onClick={() => setConfirmStatus('suspended')}>
            <Pause /> Suspend
          </Button>
        )}
        <Button
          size="lg"
          onClick={() =>
            sub &&
            setPay({
              accountId: id,
              accountName: d.account.name,
              planId: sub.plan_id,
              status: sub.status,
              currentPeriodEnd: sub.current_period_end,
              extraSeats: sub.extra_seats ?? 0,
              aiAddon: sub.ai_addon,
            })
          }
        >
          <CreditCard /> Record payment
        </Button>
      </div>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">{d.account.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Workspace · {owner ? `owner ${owner.full_name || owner.email} · ` : ''}since {fmtDate(d.account.created_at)}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-5">
          <Panel>
            <PanelHead title="Subscription" right={<StatusPill tone={st.tone}>{st.label}</StatusPill>} />
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                ['Plan', d.plan?.name ?? '—'],
                ['Price', d.monthlyPrice != null ? `${money(d.monthlyPrice)} / month` : 'Custom'],
                [d.access.state === 'trialing' ? 'Trial ends' : 'Paid until', fmtDate(d.access.endsAt)],
                ['AI add-on', sub?.ai_addon ? 'On' : 'Off'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-border bg-card-2 px-3 py-2.5">
                  <p className="text-[11.5px] text-muted-foreground">{k}</p>
                  <p className="text-[15px] font-bold text-foreground">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Field label="Plan" htmlFor="c-plan">
                <NativeSelect id="c-plan" value={form.plan_id} onChange={(e) => setForm({ ...form, plan_id: e.target.value })}>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Custom price (USD)" htmlFor="c-price">
                <Input id="c-price" inputMode="decimal" placeholder="—" value={form.custom_price} onChange={(e) => setForm({ ...form, custom_price: e.target.value })} />
              </Field>
              <Field label="Extra seats" htmlFor="c-seats">
                <Input id="c-seats" type="number" min={0} max={500} value={form.extra_seats} onChange={(e) => setForm({ ...form, extra_seats: e.target.value })} />
              </Field>
              <Field label="Extend trial" htmlFor="c-ext">
                <NativeSelect id="c-ext" value={form.extend} onChange={(e) => setForm({ ...form, extend: e.target.value })}>
                  <option value="0">No change</option>
                  {[3, 7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      + {n} days
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={form.ai_addon} onChange={(e) => setForm({ ...form, ai_addon: e.target.checked })} className="size-4 accent-[var(--primary)]" />
                AI add-on on
              </label>
              <div className="flex-1" />
              <Button size="lg" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />} Save changes
              </Button>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Usage" sub="Last 30 days" />
            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <p className="text-[12.5px] text-muted-foreground">Seats</p>
                <p className="text-[17px] font-bold">
                  {d.members.length} of {d.access.maxMembers ?? '∞'}
                </p>
                {d.access.maxMembers ? (
                  <div className="mt-1.5">
                    <Progress value={d.members.length / d.access.maxMembers} tone={d.members.length >= d.access.maxMembers ? 'amber' : 'purple'} label="Seats" />
                  </div>
                ) : null}
              </div>
              <div>
                <p className="text-[12.5px] text-muted-foreground">Messages</p>
                <p className="text-[17px] font-bold tabular-nums">{d.usage.messages30d.toLocaleString('en-US')}</p>
              </div>
              <div>
                <p className="text-[12.5px] text-muted-foreground">Billable WhatsApp messages</p>
                <p className="text-[17px] font-bold tabular-nums">{d.usage.billable30d.toLocaleString('en-US')}</p>
              </div>
            </div>
          </Panel>

          <section className="flex flex-col gap-3">
            <PanelHead title="Payments" />
            {d.payments.length ? (
              <DataTable head={['Date', 'Amount', 'Method', 'Reference', 'Period']}>
                {d.payments.map((p) => (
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
            ) : (
              <Panel className="py-6 text-center text-sm text-muted-foreground">No payments yet.</Panel>
            )}
          </section>

          <Panel>
            <PanelHead title="History" sub="From the audit log" right={<Link href={`/admin/audit?account=${id}`} className="text-[12.5px] font-semibold text-primary hover:underline">Full log</Link>} />
            {audit.length ? (
              <ul className="flex flex-col">
                {audit.map((a) => (
                  <li key={a.id} className="flex gap-3 border-t border-border py-2 text-[13px] first:border-t-0">
                    <span className="w-28 shrink-0 text-muted-foreground">{fmtDateTime(a.created_at)}</span>
                    <span className="flex-1">{a.summary}</span>
                    <span className="shrink-0 text-muted-foreground">{a.actor}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No admin actions yet.</p>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-5">
          <Panel className="flex flex-col gap-2.5">
            {owner ? (
              <div className="mb-1 flex items-center gap-3">
                <Initials name={owner.full_name || owner.email} tone="teal" size={44} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{owner.full_name || '—'}</p>
                  <p className="truncate text-xs text-muted-foreground">Owner · {owner.email}</p>
                </div>
              </div>
            ) : null}
            <Row k="WhatsApp number" v={d.whatsapp ?? 'Not connected'} />
            <Row k="Members" v={String(d.members.length)} />
            <Row k="Signed up" v={fmtDate(d.account.created_at)} />
          </Panel>

          <Panel>
            <PanelHead title="Team" />
            <ul className="flex flex-col gap-2">
              {d.members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-2.5 text-[13px]">
                  <Initials name={m.full_name || m.email} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{m.full_name || m.email}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                  </div>
                  <span className="text-xs text-muted-foreground capitalize">{m.account_role}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <PanelHead title="Internal notes" sub="Only Guardify staff see these" />
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              maxLength={4000}
              rows={4}
              aria-label="Internal notes"
              className="bg-amber-50/60 dark:bg-amber-500/10"
            />
            <p className="mt-2 text-xs text-muted-foreground">Saved with “Save changes”.</p>
          </Panel>

          <Panel>
            <PanelHead title="Tickets" right={<span className="text-xs text-muted-foreground">{d.tickets.length} total</span>} />
            {d.tickets.length ? (
              <ul className="flex flex-col gap-2">
                {d.tickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/tickets?t=${t.id}`} className="flex items-center gap-2 text-[13px] hover:underline">
                      <span className="min-w-0 flex-1 truncate">
                        #{t.number} {t.subject}
                      </span>
                      <StatusPill tone={TICKET_STATUS_LABEL[t.status]?.tone ?? 'grey'}>
                        {t.status === 'pending' ? 'Waiting on client' : TICKET_STATUS_LABEL[t.status]?.label}
                      </StatusPill>
                    </Link>
                    <p className="text-[11.5px] text-muted-foreground">{timeAgo(t.last_message_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No tickets.</p>
            )}
          </Panel>
        </div>
      </div>

      <RecordPaymentDialog
        target={pay}
        plans={plans}
        seatPrice={seatPrice}
        onClose={() => setPay(null)}
        onDone={() => {
          setPay(null)
          void load()
        }}
      />

      <AlertDialog open={!!confirmStatus} onOpenChange={(o) => (!o ? setConfirmStatus(null) : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmStatus === 'suspended' ? `Suspend ${d.account.name}?` : `Turn ${d.account.name} back on?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmStatus === 'suspended'
                ? 'The team can still sign in and read their data, but sending, bots and automations stop until you turn it back on. Nothing is deleted.'
                : 'Sending works again. If their paid period has ended, they get a 7-day trial until they pay.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmStatus && setStatus(confirmStatus)}>
              {confirmStatus === 'suspended' ? 'Suspend' : 'Turn back on'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 text-[13px]">
      <span className="text-muted-foreground">{k}</span>
      <span className="truncate text-right font-semibold">{v}</span>
    </div>
  )
}
