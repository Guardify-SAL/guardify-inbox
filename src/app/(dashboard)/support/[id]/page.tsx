'use client'

import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { toast } from 'sonner'
import { Check, ChevronLeft, Loader2, Lock, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { TicketComposer, TicketMessages, type ThreadMessage } from '@/components/saas/ticket-thread'
import {
  api,
  CATEGORY_LABEL,
  fmtDateTime,
  Panel,
  PRIORITY_LABEL,
  StatusPill,
  TICKET_STATUS_LABEL,
} from '@/components/saas/ui'
import { useAuth } from '@/hooks/use-auth'
import { hasMinRole } from '@/lib/auth/roles'
import { SAAS_MODE } from '@/lib/saas/mode'

interface Data {
  ticket: {
    id: string
    number: number
    subject: string
    category: string
    priority: string
    status: string
    created_at: string
  }
  messages: ThreadMessage[]
  replyHours: number
}

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  if (!SAAS_MODE) notFound()
  const { id } = use(params)
  return <TicketInner id={id} />
}

function TicketInner({ id }: { id: string }) {
  const { accountRole } = useAuth()
  const canWrite = !!accountRole && hasMinRole(accountRole, 'agent')
  const [data, setData] = useState<Data | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<Data>(`/api/support/tickets/${id}`))
    } catch {
      setMissing(true)
    }
  }, [id])
  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), 30_000)
    return () => clearInterval(t)
  }, [load])

  if (missing) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="font-semibold text-foreground">Ticket not found</p>
        <Link href="/support" className="mt-2 inline-block text-sm text-primary hover:underline">
          Back to Help & support
        </Link>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="flex h-48 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }

  const { ticket } = data
  const status = TICKET_STATUS_LABEL[ticket.status] ?? TICKET_STATUS_LABEL.open
  const closed = ticket.status === 'closed'

  async function setStatus(next: 'solved' | 'open') {
    setBusy(true)
    try {
      await api(`/api/support/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) })
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the ticket')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/support" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
          <ChevronLeft className="size-4" /> Help & support
        </Link>
        <div className="flex-1" />
        {canWrite && !closed ? (
          ticket.status === 'solved' ? (
            <Button variant="outline" size="lg" onClick={() => setStatus('open')} disabled={busy}>
              <RotateCcw /> Reopen
            </Button>
          ) : (
            <Button variant="outline" size="lg" onClick={() => setStatus('solved')} disabled={busy}>
              <Check /> Mark as solved
            </Button>
          )
        ) : null}
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Ticket #{ticket.number}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{ticket.subject}</p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel className="flex min-h-[420px] flex-col gap-5 p-0">
          <div className="flex-1 p-6">
            <TicketMessages messages={data.messages} viewer="client" />
          </div>
          <div className="border-t border-border p-4">
            {closed ? (
              <p className="text-center text-sm text-muted-foreground">This ticket is closed. Open a new ticket if you need more help.</p>
            ) : canWrite ? (
              <TicketComposer
                placeholder="Write a reply…"
                onSend={async (body) => {
                  try {
                    await api(`/api/support/tickets/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) })
                    await load()
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Could not send')
                    throw err
                  }
                }}
              />
            ) : (
              <p className="text-center text-sm text-muted-foreground">Viewers can read tickets only.</p>
            )}
          </div>
        </Panel>
        <Panel className="flex flex-col gap-3">
          <h2 className="text-[15px] font-bold text-foreground">Details</h2>
          <Row label="Status">
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </Row>
          <Row label="Priority">
            <StatusPill tone={PRIORITY_LABEL[ticket.priority]?.tone ?? 'grey'}>{PRIORITY_LABEL[ticket.priority]?.label}</StatusPill>
          </Row>
          <Row label="Category">{CATEGORY_LABEL[ticket.category] ?? ticket.category}</Row>
          <Row label="Opened">{fmtDateTime(ticket.created_at)}</Row>
          <Row label="Reply target">within {data.replyHours} working hours</Row>
          <div className="mt-1 flex items-start gap-2 rounded-xl bg-card-2 px-3 py-2.5 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            Only your team and Guardify support can see this ticket.
          </div>
        </Panel>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-semibold text-foreground">{children}</span>
    </div>
  )
}
