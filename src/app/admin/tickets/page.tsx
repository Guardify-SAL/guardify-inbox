'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Headphones, Loader2, RotateCcw, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TicketComposer, TicketMessages, type ThreadMessage } from '@/components/saas/ticket-thread'
import {
  api,
  CATEGORY_LABEL,
  EmptyState,
  fmtDateTime,
  NativeSelect,
  PillTabs,
  PRIORITY_LABEL,
  StatusPill,
  timeAgo,
} from '@/components/saas/ui'
import { cn } from '@/lib/utils'

interface ListRow {
  id: string
  number: number
  subject: string
  priority: string
  status: string
  last_message_at: string
  minutesToTarget: number | null
  accounts: { name: string } | null
}

interface Detail {
  ticket: {
    id: string
    number: number
    subject: string
    category: string
    priority: string
    status: string
    assigned_to: string | null
    created_at: string
    account_id: string
    accounts: { id: string; name: string } | null
  }
  messages: ThreadMessage[]
  subscription: { plan_id: string; status: string } | null
  staff: { user_id: string; name: string }[]
}

function slaLabel(min: number | null, status: string) {
  if (status === 'pending') return { text: 'Waiting on client', tone: 'grey' as const }
  if (min == null) return null
  if (min < 0) return { text: 'Past target', tone: 'red' as const }
  return { text: min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h left`, tone: 'amber' as const }
}

export default function AdminTicketsPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  )
}

function Inner() {
  const router = useRouter()
  const params = useSearchParams()
  const selected = params.get('t')
  const [view, setView] = useState<'open' | 'mine' | 'solved'>('open')
  const [q, setQ] = useState('')
  const [list, setList] = useState<{ tickets: ListRow[]; counts: { open: number; mine: number } } | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)

  const loadList = useCallback(async () => {
    try {
      const d = await api<{ tickets: ListRow[]; counts: { open: number; mine: number } }>(
        `/api/platform/tickets?view=${view}&q=${encodeURIComponent(q)}`,
      )
      setList(d)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load tickets')
    }
  }, [view, q])

  const loadDetail = useCallback(async () => {
    if (!selected) return setDetail(null)
    try {
      setDetail(await api<Detail>(`/api/platform/tickets/${selected}`))
    } catch {
      setDetail(null)
    }
  }, [selected])

  useEffect(() => {
    const t = setTimeout(() => void loadList(), q ? 250 : 0)
    return () => clearTimeout(t)
  }, [loadList, q])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    void loadDetail()
  }, [loadDetail])
  useEffect(() => {
    const t = setInterval(() => {
      void loadList()
      void loadDetail()
    }, 30_000)
    return () => clearInterval(t)
  }, [loadList, loadDetail])

  async function patch(body: Record<string, unknown>) {
    if (!detail) return
    try {
      await api(`/api/platform/tickets/${detail.ticket.id}`, { method: 'PATCH', body: JSON.stringify(body) })
      await Promise.all([loadDetail(), loadList()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update')
    }
  }

  return (
    <div className="-m-4 flex h-[calc(100vh-68px)] overflow-hidden border-border bg-card sm:-m-7">
      <aside className={cn('flex w-full flex-col border-r border-border md:w-[380px] md:shrink-0', selected && 'hidden md:flex')}>
        <div className="flex flex-col gap-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subject or #number" aria-label="Search tickets" className="h-10 pl-9" />
          </div>
          <PillTabs
            label="Ticket view"
            value={view}
            onChange={setView}
            items={[
              { id: 'open', label: 'Open', count: list?.counts.open ?? null },
              { id: 'mine', label: 'Mine', count: list?.counts.mine ?? null },
              { id: 'solved', label: 'Solved' },
            ]}
          />
        </div>
        <ul className="flex-1 overflow-y-auto">
          {!list ? (
            <li className="flex h-32 items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" aria-label="Loading" />
            </li>
          ) : list.tickets.length === 0 ? (
            <li>
              <EmptyState icon={Headphones} title="No tickets here" />
            </li>
          ) : (
            list.tickets.map((t) => {
              const sla = slaLabel(t.minutesToTarget, t.status)
              const active = t.id === selected
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => router.replace(`/admin/tickets?t=${t.id}`, { scroll: false })}
                    className={cn(
                      'flex w-full flex-col gap-1.5 border-t border-border px-4 py-3 text-left hover:bg-muted/50',
                      active && 'border-l-[3px] border-l-primary bg-primary-soft hover:bg-primary-soft',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-bold text-muted-foreground">#{t.number}</span>
                      <span className="flex-1 truncate text-[13px] font-semibold">{t.accounts?.name ?? 'Client'}</span>
                      <span className="text-[11.5px] text-muted-foreground">{timeAgo(t.last_message_at)}</span>
                    </span>
                    <span className="line-clamp-2 text-[13px] text-foreground/80">{t.subject}</span>
                    <span className="flex gap-1.5">
                      <StatusPill tone={PRIORITY_LABEL[t.priority]?.tone ?? 'grey'}>{PRIORITY_LABEL[t.priority]?.label}</StatusPill>
                      {sla ? <StatusPill tone={sla.tone}>{sla.text}</StatusPill> : null}
                      {t.status === 'solved' || t.status === 'closed' ? <StatusPill tone="green">{t.status === 'solved' ? 'Solved' : 'Closed'}</StatusPill> : null}
                    </span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      </aside>

      <section className={cn('flex min-w-0 flex-1 flex-col bg-background', !selected && 'hidden md:flex')}>
        {!detail ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState icon={Headphones} title={selected ? 'Loading…' : 'Choose a ticket'} />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-5 py-3.5">
              <button type="button" className="text-sm font-semibold text-primary md:hidden" onClick={() => router.replace('/admin/tickets')}>
                ← Back
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[15px] font-bold">
                  #{detail.ticket.number} · {detail.ticket.subject}
                </h2>
                <p className="truncate text-xs text-muted-foreground">
                  <Link href={`/admin/clients/${detail.ticket.account_id}`} className="hover:underline">
                    {detail.ticket.accounts?.name ?? 'Client'}
                  </Link>
                  {detail.subscription ? ` · ${detail.subscription.plan_id} plan` : ''} · {CATEGORY_LABEL[detail.ticket.category]} · opened {fmtDateTime(detail.ticket.created_at)}
                </p>
              </div>
              <NativeSelect
                aria-label="Assigned to"
                className="h-9 w-40"
                value={detail.ticket.assigned_to ?? ''}
                onChange={(e) => patch({ assigned_to: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {detail.staff.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect aria-label="Priority" className="h-9 w-28" value={detail.ticket.priority} onChange={(e) => patch({ priority: e.target.value })}>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </NativeSelect>
              {detail.ticket.status === 'solved' || detail.ticket.status === 'closed' ? (
                <Button variant="outline" size="lg" onClick={() => patch({ status: 'open' })}>
                  <RotateCcw /> Reopen
                </Button>
              ) : (
                <Button size="lg" onClick={() => patch({ status: 'solved' })}>
                  <Check /> Solve
                </Button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <TicketMessages messages={detail.messages} viewer="staff" />
            </div>
            <div className="border-t border-border bg-card px-5 py-4">
              <TicketComposer
                allowInternal
                disabled={detail.ticket.status === 'closed'}
                placeholder={`Reply to ${detail.ticket.accounts?.name ?? 'the client'}…`}
                onSend={async (body, internal) => {
                  try {
                    await api(`/api/platform/tickets/${detail.ticket.id}/messages`, { method: 'POST', body: JSON.stringify({ body, internal }) })
                    await Promise.all([loadDetail(), loadList()])
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Could not send')
                    throw err
                  }
                }}
              />
            </div>
          </>
        )}
      </section>
    </div>
  )
}
