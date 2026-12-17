'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CreditCard, Download, Loader2, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RecordPaymentDialog, type PaymentTarget } from '@/components/admin/record-payment-dialog'
import { useCatalog } from '@/components/admin/use-catalog'
import { api, DataTable, EmptyState, Field, fmtDate, Initials, Kpi, METHOD_LABEL, money, NativeSelect, Panel } from '@/components/saas/ui'

interface Payment {
  id: string
  account_id: string
  plan_id: string | null
  amount: number | string
  currency: string
  method: string
  reference: string | null
  months: number
  period_start: string
  period_end: string
  created_at: string
  recorded_by_name: string | null
  accounts: { name: string } | null
}

interface AccountRow {
  id: string
  name: string
  subscription: { plan_id: string; status: string; current_period_end: string | null; extra_seats: number; ai_addon: boolean } | null
}

function csvCell(v: unknown) {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replaceAll('"', '""')}"`
}

export default function AdminPaymentsPage() {
  const { plans, seatPrice } = useCatalog()
  const [rows, setRows] = useState<Payment[] | null>(null)
  const [picker, setPicker] = useState<AccountRow[] | null>(null)
  const [chosen, setChosen] = useState('')
  const [target, setTarget] = useState<PaymentTarget | null>(null)

  const load = useCallback(async () => {
    try {
      setRows((await api<{ payments: Payment[] }>('/api/platform/payments')).payments)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load payments')
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    void load()
  }, [load])

  const totals = useMemo(() => {
    const now = new Date()
    const m = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    let thisMonth = 0
    let lastMonth = 0
    let count = 0
    for (const p of rows ?? []) {
      const d = new Date(p.created_at)
      if (m(d) === m(now)) {
        thisMonth += Number(p.amount) || 0
        count++
      } else if (m(d) === m(prev)) lastMonth += Number(p.amount) || 0
    }
    return { thisMonth, lastMonth, count }
  }, [rows])

  async function openPicker() {
    try {
      const d = await api<{ accounts: AccountRow[] }>('/api/platform/accounts')
      setPicker(d.accounts)
      setChosen(d.accounts[0]?.id ?? '')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load clients')
    }
  }

  function pick() {
    const a = picker?.find((x) => x.id === chosen)
    if (!a?.subscription) return
    setPicker(null)
    setTarget({
      accountId: a.id,
      accountName: a.name,
      planId: a.subscription.plan_id,
      status: a.subscription.status,
      currentPeriodEnd: a.subscription.current_period_end,
      extraSeats: a.subscription.extra_seats ?? 0,
      aiAddon: a.subscription.ai_addon,
    })
  }

  function exportCsv() {
    const head = ['Date', 'Client', 'Amount', 'Currency', 'Method', 'Reference', 'Months', 'Period start', 'Period end', 'Recorded by']
    const lines = [head.map(csvCell).join(',')].concat(
      (rows ?? []).map((p) =>
        [p.created_at.slice(0, 10), p.accounts?.name, p.amount, p.currency, METHOD_LABEL[p.method] ?? p.method, p.reference, p.months, p.period_start.slice(0, 10), p.period_end.slice(0, 10), p.recorded_by_name]
          .map(csvCell)
          .join(','),
      ),
    )
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `guardify-payments-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Received this month" icon={CreditCard} value={money(totals.thisMonth)} note={`${totals.count} payment${totals.count === 1 ? '' : 's'}`} />
        <Kpi label="Last month" icon={CreditCard} value={money(totals.lastMonth)} />
        <Kpi label="All time" icon={CreditCard} value={money((rows ?? []).reduce((t, p) => t + (Number(p.amount) || 0), 0))} note="Last 500 payments" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-[15px] font-bold">All payments</h2>
        <Button variant="outline" size="lg" onClick={exportCsv} disabled={!rows?.length}>
          <Download /> Export
        </Button>
        <Button size="lg" onClick={openPicker}>
          <Plus /> Record payment
        </Button>
      </div>
      {!rows ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-label="Loading" />
        </div>
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={CreditCard} title="No payments recorded yet">
            When a client pays by Whish, OMT, bank or cash, record it here and their plan turns on.
          </EmptyState>
        </Panel>
      ) : (
        <DataTable head={['Date', 'Client', 'Amount', 'Method', 'Reference', 'Period', 'Recorded by']}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{fmtDate(p.created_at)}</td>
              <td>
                <Link href={`/admin/clients/${p.account_id}`} className="flex items-center gap-2.5 font-semibold hover:underline">
                  <Initials name={p.accounts?.name ?? '?'} tone="teal" size={28} />
                  {p.accounts?.name ?? 'Deleted workspace'}
                </Link>
              </td>
              <td className="font-semibold tabular-nums">{money(p.amount, p.currency)}</td>
              <td>{METHOD_LABEL[p.method] ?? p.method}</td>
              <td className="text-muted-foreground">{p.reference ?? '—'}</td>
              <td className="text-muted-foreground">
                {fmtDate(p.period_start, { day: 'numeric', month: 'short' })} – {fmtDate(p.period_end)}
              </td>
              <td className="text-muted-foreground">{p.recorded_by_name ?? '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}

      <Dialog open={!!picker} onOpenChange={(o) => (!o ? setPicker(null) : undefined)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Which client paid?</DialogTitle>
          </DialogHeader>
          <Field label="Client" htmlFor="pick-client">
            <NativeSelect id="pick-client" value={chosen} onChange={(e) => setChosen(e.target.value)}>
              {(picker ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Button size="lg" onClick={pick} disabled={!chosen}>
            Continue
          </Button>
        </DialogContent>
      </Dialog>

      <RecordPaymentDialog
        target={target}
        plans={plans}
        seatPrice={seatPrice}
        onClose={() => setTarget(null)}
        onDone={() => {
          setTarget(null)
          void load()
        }}
      />
    </div>
  )
}
