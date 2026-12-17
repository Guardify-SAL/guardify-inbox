'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, Clock, CreditCard, FileText, Headphones, Loader2, Sparkles, Users } from 'lucide-react'

import {
  ACCESS_LABEL,
  api,
  DataTable,
  fmtDate,
  IconTile,
  Initials,
  Kpi,
  money,
  Panel,
  PanelHead,
  StatusPill,
  Tag,
} from '@/components/saas/ui'

interface Overview {
  kpis: {
    mrr: number
    receivedThisMonth: number
    receivedLastMonth: number
    paying: number
    trials: number
    trialsEndingSoon: number
    openTickets: number
    lateTickets: number
    openRequests: number
    workspaces: number
  }
  funnel: { signedUp: number; connectedWhatsApp: number; firstConversation: number; paying: number }
  requests: { id: string; kind: string; plan_id: string; extra_seats: number | null; method: string | null; created_at: string; account_id: string; accounts: { name: string } | null }[]
  trialsEnding: { id: string; name: string; daysLeft: number; plan: string | null }[]
  lateTickets: { id: string; number: number; subject: string; account: string | null; minutesLate: number }[]
  newest: { id: string; name: string; created_at: string; plan: string | null; access: { state: string } }[]
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function late(min: number) {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [name, setName] = useState('')

  useEffect(() => {
    api<Overview>('/api/platform/overview')
      .then(setData)
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Could not load'))
    api<{ name: string }>('/api/platform/me')
      .then((m) => setName(m.name?.split(' ')[0] ?? ''))
      .catch(() => undefined)
  }, [])

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }
  const { kpis, funnel } = data
  const change = kpis.receivedLastMonth ? Math.round(((kpis.receivedThisMonth - kpis.receivedLastMonth) / kpis.receivedLastMonth) * 100) : null
  const conv = funnel.signedUp ? Math.round((funnel.paying / funnel.signedUp) * 100) : 0
  const todo = [
    kpis.openRequests ? `${kpis.openRequests} plan request${kpis.openRequests > 1 ? 's' : ''}` : null,
    kpis.openTickets ? `${kpis.openTickets} open ticket${kpis.openTickets > 1 ? 's' : ''}` : null,
  ].filter(Boolean)

  type Item = { key: string; icon: typeof FileText; tone: 'purple' | 'amber' | 'red'; title: string; sub: string; href: string; cta: string }
  const items: Item[] = [
    ...data.requests.slice(0, 4).map<Item>((r) => ({
      key: `r${r.id}`,
      icon: FileText,
      tone: 'purple',
      title: `${r.accounts?.name ?? 'Client'} ${r.kind === 'seats' ? `wants ${r.extra_seats} extra seat${r.extra_seats === 1 ? '' : 's'}` : r.kind === 'ai' ? 'wants the AI add-on' : `wants ${r.plan_id}`}`,
      sub: `Plan request${r.method ? ` · pays by ${r.method}` : ''}`,
      href: `/admin/clients/${r.account_id}`,
      cta: 'Review',
    })),
    ...data.lateTickets.slice(0, 3).map<Item>((t) => ({
      key: `t${t.id}`,
      icon: AlertTriangle,
      tone: 'red',
      title: `Ticket #${t.number} past reply target`,
      sub: `${t.account ?? 'Client'} · ${late(t.minutesLate)} late`,
      href: `/admin/tickets?t=${t.id}`,
      cta: 'Open',
    })),
    ...data.trialsEnding.slice(0, 3).map<Item>((a) => ({
      key: `a${a.id}`,
      icon: Clock,
      tone: 'amber',
      title: `${a.name} trial ${a.daysLeft === 0 ? 'ends today' : `ends in ${a.daysLeft} day${a.daysLeft > 1 ? 's' : ''}`}`,
      sub: a.plan ? `${a.plan} trial` : 'Trial',
      href: `/admin/clients/${a.id}`,
      cta: 'View',
    })),
  ]

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {greeting()}
          {name ? `, ${name}` : ''}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {todo.length ? `${todo.join(' and ')} need you.` : 'Nothing is waiting on you right now.'}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Monthly revenue"
          icon={CreditCard}
          value={money(kpis.mrr)}
          note={`${money(kpis.receivedThisMonth)} received this month${change != null ? ` · ${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}%` : ''}`}
          tone={change == null ? 'grey' : change >= 0 ? 'up' : 'down'}
        />
        <Kpi label="Paying clients" icon={Users} value={kpis.paying} note={`${kpis.workspaces} workspaces in total`} />
        <Kpi
          label="In free trial"
          icon={Clock}
          value={kpis.trials}
          note={kpis.trialsEndingSoon ? `${kpis.trialsEndingSoon} end within 3 days` : 'None ending soon'}
          tone={kpis.trialsEndingSoon ? 'warn' : 'grey'}
        />
        <Kpi
          label="Open tickets"
          icon={Headphones}
          value={kpis.openTickets}
          note={kpis.lateTickets ? `${kpis.lateTickets} past reply target` : 'All within target'}
          tone={kpis.lateTickets ? 'down' : 'grey'}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Panel>
          <PanelHead title="Trial to paid" sub="Workspaces created in the last 90 days" />
          <div className="flex flex-col gap-4">
            {[
              ['Signed up', funnel.signedUp, 'bg-primary/35'],
              ['Connected WhatsApp', funnel.connectedWhatsApp, 'bg-primary/55'],
              ['Had a first conversation', funnel.firstConversation, 'bg-primary/80'],
              ['Became paying', funnel.paying, 'bg-primary'],
            ].map(([label, n, cls]) => (
              <div key={label as string}>
                <div className="mb-1.5 flex justify-between text-[13px]">
                  <span className="font-medium text-foreground">{label}</span>
                  <span className="font-bold text-foreground">{n}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${cls}`}
                    style={{ width: `${funnel.signedUp ? ((n as number) / funnel.signedUp) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2.5 text-[12.5px] font-medium text-primary-text">
            <Sparkles className="size-4 shrink-0" />
            {funnel.signedUp ? `${conv}% of recent sign-ups became paying clients.` : 'No sign-ups yet in the last 90 days.'}
          </div>
        </Panel>

        <Panel>
          <PanelHead title="Needs you" right={<Link href="/admin/requests" className="text-[12.5px] font-semibold text-primary hover:underline">See all</Link>} />
          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">All clear.</p>
          ) : (
            <ul className="flex flex-col">
              {items.map((it) => (
                <li key={it.key} className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
                  <IconTile icon={it.icon} tone={it.tone} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-foreground">{it.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{it.sub}</p>
                  </div>
                  <Link
                    href={it.href}
                    className="rounded-[10px] border border-border bg-card px-3 py-1.5 text-[12.5px] font-semibold hover:bg-muted"
                  >
                    {it.cta}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <section className="flex flex-col gap-3">
        <PanelHead title="Newest sign-ups" right={<Link href="/admin/clients" className="text-[12.5px] font-semibold text-primary hover:underline">All clients</Link>} />
        <DataTable head={['Client', 'Plan', 'Status', 'Signed up']}>
          {data.newest.map((a) => {
            const st = ACCESS_LABEL[a.access.state] ?? ACCESS_LABEL.expired
            return (
              <tr key={a.id}>
                <td>
                  <Link href={`/admin/clients/${a.id}`} className="flex items-center gap-2.5 font-semibold hover:underline">
                    <Initials name={a.name} tone="teal" size={30} />
                    {a.name}
                  </Link>
                </td>
                <td>{a.plan ? <Tag>{a.plan}</Tag> : '—'}</td>
                <td>
                  <StatusPill tone={st.tone}>{st.label}</StatusPill>
                </td>
                <td className="text-muted-foreground">{fmtDate(a.created_at)}</td>
              </tr>
            )
          })}
        </DataTable>
      </section>
    </div>
  )
}
