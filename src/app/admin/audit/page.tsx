'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Download, FileClock, Loader2, Lock, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, DataTable, EmptyState, fmtDateTime, Initials, Panel, PillTabs, StatusPill, type Tone } from '@/components/saas/ui'

interface Entry {
  id: number
  created_at: string
  actor: string
  action: string
  category: string
  account: string | null
  summary: string
  ip: string | null
}

const CAT_TONE: Record<string, Tone> = {
  billing: 'green',
  access: 'red',
  plans: 'purple',
  support: 'blue',
  security: 'amber',
  settings: 'teal',
  other: 'grey',
}

type Cat = 'all' | 'billing' | 'access' | 'plans' | 'support' | 'settings'

export default function AuditPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  )
}

function Inner() {
  const params = useSearchParams()
  const account = params.get('account')
  const [cat, setCat] = useState<Cat>('all')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [next, setNext] = useState<number | null>(null)
  const [more, setMore] = useState(false)

  const query = useCallback(
    (before?: number) => {
      const p = new URLSearchParams()
      if (cat !== 'all') p.set('category', cat)
      if (q.trim()) p.set('q', q.trim())
      if (account) p.set('account', account)
      if (before) p.set('before', String(before))
      return p.toString()
    },
    [cat, q, account],
  )

  const load = useCallback(async () => {
    try {
      const d = await api<{ entries: Entry[]; nextBefore: number | null }>(`/api/platform/audit?${query()}`)
      setRows(d.entries)
      setNext(d.nextBefore)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load the log')
    }
  }, [query])

  useEffect(() => {
    const t = setTimeout(() => void load(), q ? 250 : 0)
    return () => clearTimeout(t)
  }, [load, q])

  async function loadMore() {
    if (!next) return
    setMore(true)
    try {
      const d = await api<{ entries: Entry[]; nextBefore: number | null }>(`/api/platform/audit?${query(next)}`)
      setRows((r) => [...(r ?? []), ...d.entries])
      setNext(d.nextBefore)
    } finally {
      setMore(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search action, person or client" aria-label="Search the log" className="h-10 pl-9" />
        </div>
        <PillTabs
          label="Filter by type"
          value={cat}
          onChange={setCat}
          items={[
            { id: 'all', label: 'All' },
            { id: 'billing', label: 'Billing' },
            { id: 'access', label: 'Access' },
            { id: 'plans', label: 'Plans' },
            { id: 'support', label: 'Support' },
            { id: 'settings', label: 'Settings' },
          ]}
        />
        <div className="flex-1" />
        <a href={`/api/platform/audit?${query()}&format=csv`} download>
          <Button variant="outline" size="lg">
            <Download /> Export CSV
          </Button>
        </a>
      </div>
      {account ? <p className="text-[13px] text-muted-foreground">Showing one client only.</p> : null}

      {!rows ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-label="Loading" />
        </div>
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={FileClock} title="Nothing recorded yet" />
        </Panel>
      ) : (
        <DataTable head={['When', 'Who', 'Action', 'Client', 'Type', 'IP']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(r.created_at)}</td>
              <td>
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <Initials name={r.actor} tone={r.actor === 'System' ? 'grey' : 'purple'} size={26} />
                  {r.actor}
                </span>
              </td>
              <td className="font-medium">{r.summary}</td>
              <td className="text-muted-foreground">{r.account ?? '—'}</td>
              <td>
                <StatusPill tone={CAT_TONE[r.category] ?? 'grey'}>{r.category[0].toUpperCase() + r.category.slice(1)}</StatusPill>
              </td>
              <td className="text-muted-foreground tabular-nums">{r.ip ?? '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {next ? (
        <div className="flex justify-center">
          <Button variant="outline" size="lg" onClick={loadMore} disabled={more}>
            {more ? <Loader2 className="animate-spin" /> : null} Load older
          </Button>
        </div>
      ) : null}
      <div className="flex items-center gap-2.5 rounded-xl bg-primary-soft px-4 py-3 text-[12.5px] font-medium text-primary-text">
        <Lock className="size-4 shrink-0" />
        The audit log cannot be edited or deleted, including by the platform owner.
      </div>
    </div>
  )
}
