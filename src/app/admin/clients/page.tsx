'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Building2, Download, Loader2, Search } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { PlanRequests } from '@/components/admin/plan-requests'
import { useCatalog } from '@/components/admin/use-catalog'
import {
  ACCESS_LABEL,
  api,
  DataTable,
  EmptyState,
  fmtDate,
  Initials,
  money,
  Panel,
  PillTabs,
  StatusPill,
  Tag,
} from '@/components/saas/ui'

interface Row {
  id: string
  name: string
  created_at: string
  owner: { full_name: string; email: string } | null
  members: number
  whatsapp: string | null
  open_requests: number
  subscription: {
    plan_id: string
    status: string
    custom_price: number | string | null
    extra_seats: number
    current_period_end: string | null
    trial_ends_at: string | null
  } | null
  access: { state: string; maxMembers: number | null; daysLeft: number | null; endsAt: string | null }
}

type View = 'all' | 'paying' | 'trial' | 'attention' | 'paused'

function csvCell(v: unknown) {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replaceAll('"', '""')}"`
}

export default function AdminClientsPage() {
  const router = useRouter()
  const { plans, seatPrice } = useCatalog()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [view, setView] = useState<View>('all')
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api<{ accounts: Row[] }>('/api/platform/accounts')
      setRows(d.accounts)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load clients')
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    void load()
  }, [load])

  const planOf = useCallback((id?: string) => plans.find((p) => p.id === id), [plans])
  const mrrOf = (r: Row) => {
    if (r.access.state !== 'active' && r.access.state !== 'grace') return null
    const s = r.subscription
    if (!s) return null
    if (s.custom_price != null && s.custom_price !== '') return Number(s.custom_price)
    const p = planOf(s.plan_id)
    return p?.price_monthly != null ? Number(p.price_monthly) + (s.extra_seats ?? 0) * seatPrice : null
  }

  const groups = useMemo(() => {
    const all = rows ?? []
    return {
      all,
      paying: all.filter((r) => r.access.state === 'active' || r.access.state === 'grace'),
      trial: all.filter((r) => r.access.state === 'trialing'),
      attention: all.filter((r) => r.access.state === 'grace' || r.access.state === 'expired' || r.open_requests > 0),
      paused: all.filter((r) => r.access.state === 'suspended' || r.access.state === 'canceled'),
    }
  }, [rows])

  const shown = groups[view].filter((r) => {
    if (!q.trim()) return true
    const s = q.trim().toLowerCase()
    return [r.name, r.owner?.full_name, r.owner?.email, r.whatsapp].some((v) => v?.toLowerCase().includes(s))
  })

  function exportCsv() {
    const head = ['Client', 'Owner', 'Email', 'Plan', 'Status', 'Seats', 'Next payment / trial end', 'MRR', 'Signed up']
    const lines = [head.map(csvCell).join(',')].concat(
      shown.map((r) =>
        [
          r.name,
          r.owner?.full_name,
          r.owner?.email,
          planOf(r.subscription?.plan_id)?.name ?? r.subscription?.plan_id,
          ACCESS_LABEL[r.access.state]?.label ?? r.access.state,
          `${r.members}/${r.access.maxMembers ?? '∞'}`,
          r.access.endsAt?.slice(0, 10),
          mrrOf(r),
          r.created_at.slice(0, 10),
        ]
          .map(csvCell)
          .join(','),
      ),
    )
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `guardify-clients-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-5">
      <PlanRequests compact onChanged={load} />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clients, owner or phone"
            aria-label="Search clients"
            className="h-10 pl-9"
          />
        </div>
        <PillTabs
          label="Filter clients"
          value={view}
          onChange={setView}
          items={[
            { id: 'all', label: 'All', count: groups.all.length },
            { id: 'paying', label: 'Paying', count: groups.paying.length },
            { id: 'trial', label: 'Trial', count: groups.trial.length },
            { id: 'attention', label: 'Needs attention', count: groups.attention.length },
            { id: 'paused', label: 'Paused', count: groups.paused.length },
          ]}
        />
        <div className="flex-1" />
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-border bg-card px-3.5 text-[13px] font-semibold shadow-card hover:bg-muted"
        >
          <Download className="size-4" /> Export
        </button>
      </div>

      {!rows ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-label="Loading" />
        </div>
      ) : shown.length === 0 ? (
        <Panel>
          <EmptyState icon={Building2} title="No clients here" />
        </Panel>
      ) : (
        <DataTable head={['Client', 'Owner', 'Plan', 'Status', 'Seats', 'Next payment', 'MRR', 'Signed up']}>
          {shown.map((r) => {
            const st = ACCESS_LABEL[r.access.state] ?? ACCESS_LABEL.expired
            const overdue = r.access.state === 'grace' || r.access.state === 'expired'
            const mrr = mrrOf(r)
            return (
              <tr key={r.id} className="cursor-pointer hover:bg-muted/50" onClick={() => router.push(`/admin/clients/${r.id}`)}>
                <td>
                  <Link href={`/admin/clients/${r.id}`} className="flex items-center gap-2.5 font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                    <Initials name={r.name} tone="teal" size={30} />
                    <span>
                      {r.name}
                      {r.open_requests ? <span className="ml-2 text-[11px] font-bold text-primary">request</span> : null}
                    </span>
                  </Link>
                </td>
                <td className="text-muted-foreground">{r.owner?.full_name || r.owner?.email || '—'}</td>
                <td>
                  <Tag>{planOf(r.subscription?.plan_id)?.name ?? r.subscription?.plan_id ?? '—'}</Tag>
                </td>
                <td>
                  <StatusPill tone={st.tone}>
                    {r.access.state === 'trialing' && (r.access.daysLeft ?? 99) <= 3 ? 'Trial ends soon' : st.label}
                  </StatusPill>
                </td>
                <td className="tabular-nums">
                  {r.members} / {r.access.maxMembers ?? '∞'}
                </td>
                <td className={overdue ? 'font-medium text-red-600' : 'text-muted-foreground'}>
                  {r.access.state === 'trialing'
                    ? `Trial · ${r.access.daysLeft} day${r.access.daysLeft === 1 ? '' : 's'}`
                    : r.access.endsAt
                      ? `${overdue ? 'Overdue since ' : ''}${fmtDate(r.access.endsAt, { day: 'numeric', month: 'short' })}`
                      : '—'}
                </td>
                <td className="font-semibold tabular-nums">{mrr != null ? money(mrr) : '—'}</td>
                <td className="text-muted-foreground">{fmtDate(r.created_at)}</td>
              </tr>
            )
          })}
        </DataTable>
      )}
    </div>
  )
}
