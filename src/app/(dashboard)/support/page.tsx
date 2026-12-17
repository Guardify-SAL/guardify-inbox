'use client'

// Help & support (inbox.guardify.cloud): open a ticket with Guardify, see
// your tickets, or reach the team on WhatsApp.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { notFound, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { BookOpen, Loader2, MessageCircle, Plus, Ticket } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  api,
  CATEGORY_LABEL,
  DataTable,
  EmptyState,
  Field,
  IconTile,
  NativeSelect,
  Panel,
  PillTabs,
  PRIORITY_LABEL,
  StatusPill,
  Tag,
  TICKET_STATUS_LABEL,
  timeAgo,
} from '@/components/saas/ui'
import { useAuth } from '@/hooks/use-auth'
import { hasMinRole } from '@/lib/auth/roles'
import { SAAS_MODE } from '@/lib/saas/mode'

interface TicketRow {
  id: string
  number: number
  subject: string
  category: string
  priority: string
  status: string
  last_message_at: string
}

interface Data {
  tickets: TicketRow[]
  settings: { support_email: string | null; support_whatsapp: string | null; support_reply_hours: number } | null
}

export default function SupportPage() {
  if (!SAAS_MODE) notFound()
  return <SupportInner />
}

function SupportInner() {
  const router = useRouter()
  const { accountRole } = useAuth()
  const canWrite = !!accountRole && hasMinRole(accountRole, 'agent')
  const [data, setData] = useState<Data | null>(null)
  const [view, setView] = useState<'open' | 'solved'>('open')
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<Data>('/api/support/tickets'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load tickets')
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    void load()
  }, [load])

  const tickets = data?.tickets ?? []
  const open = tickets.filter((t) => t.status === 'open' || t.status === 'pending')
  const done = tickets.filter((t) => t.status === 'solved' || t.status === 'closed')
  const shown = view === 'open' ? open : done
  const waiting = open.filter((t) => t.status === 'pending').length
  const wa = data?.settings?.support_whatsapp
  const waLink = wa ? `https://wa.me/${wa.replace(/[^\d]/g, '')}` : null

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Help & support</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Talk to the Guardify team · replies within {data?.settings?.support_reply_hours ?? 4} working hours
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Panel className="flex flex-col items-start gap-3">
          <IconTile icon={Ticket} size="lg" />
          <div>
            <p className="text-[15px] font-bold text-foreground">Open a ticket</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">Billing, problems, questions or a feature request</p>
          </div>
          {canWrite ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New ticket
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">Viewers can read tickets only.</p>
          )}
        </Panel>
        <Panel className="flex flex-col items-start gap-3">
          <IconTile icon={MessageCircle} size="lg" />
          <div>
            <p className="text-[15px] font-bold text-foreground">Chat on WhatsApp</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">{wa ? `${wa} · weekdays` : 'Not set up yet'}</p>
          </div>
          {waLink ? (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium shadow-card hover:bg-muted"
            >
              Open chat
            </a>
          ) : null}
        </Panel>
        <Panel className="flex flex-col items-start gap-3">
          <IconTile icon={BookOpen} size="lg" />
          <div>
            <p className="text-[15px] font-bold text-foreground">Email us</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">{data?.settings?.support_email ?? 'Use a ticket so nothing gets lost'}</p>
          </div>
          {data?.settings?.support_email ? (
            <a
              href={`mailto:${data.settings.support_email}`}
              className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium shadow-card hover:bg-muted"
            >
              Send email
            </a>
          ) : null}
        </Panel>
      </div>

      <section aria-labelledby="tickets-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h2 id="tickets-title" className="text-[15px] font-bold text-foreground">
              Your tickets
            </h2>
            <p className="text-xs text-muted-foreground">
              {open.length} open{waiting ? ` · ${waiting} waiting on you` : ''}
            </p>
          </div>
          <PillTabs
            label="Ticket filter"
            value={view}
            onChange={setView}
            items={[
              { id: 'open', label: 'Open', count: open.length },
              { id: 'solved', label: 'Solved', count: done.length },
            ]}
          />
        </div>
        {!data ? (
          <div className="flex h-32 items-center justify-center text-muted-foreground">
            <Loader2 className="size-5 animate-spin" aria-label="Loading" />
          </div>
        ) : shown.length === 0 ? (
          <Panel>
            <EmptyState icon={Ticket} title={view === 'open' ? 'No open tickets' : 'No solved tickets yet'}>
              {view === 'open' ? 'When you open a ticket, it shows here with every reply from Guardify.' : null}
            </EmptyState>
          </Panel>
        ) : (
          <DataTable head={['Ticket', 'Subject', 'Category', 'Priority', 'Last update', 'Status']}>
            {shown.map((t) => (
              <tr
                key={t.id}
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => router.push(`/support/${t.id}`)}
              >
                <td className="font-semibold">#{t.number}</td>
                <td>
                  <Link href={`/support/${t.id}`} className="font-semibold text-foreground hover:underline">
                    {t.subject}
                  </Link>
                </td>
                <td>
                  <Tag>{CATEGORY_LABEL[t.category] ?? t.category}</Tag>
                </td>
                <td>
                  <StatusPill tone={PRIORITY_LABEL[t.priority]?.tone ?? 'grey'}>{PRIORITY_LABEL[t.priority]?.label ?? t.priority}</StatusPill>
                </td>
                <td className="text-muted-foreground">{timeAgo(t.last_message_at)}</td>
                <td>
                  <StatusPill tone={TICKET_STATUS_LABEL[t.status]?.tone ?? 'grey'}>
                    {TICKET_STATUS_LABEL[t.status]?.label ?? t.status}
                  </StatusPill>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <NewTicketDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false)
          router.push(`/support/${id}`)
        }}
      />
    </div>
  )
}

function NewTicketDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('question')
  const [priority, setPriority] = useState('normal')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (open) {
      setSubject('')
      setCategory('question')
      setPriority('normal')
      setMessage('')
    }
  }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const t = await api<{ id: string }>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, category, priority, message }),
      })
      toast.success('Ticket sent to Guardify')
      onCreated(t.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the ticket')
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New ticket</DialogTitle>
            <DialogDescription>Tell us what happened. The more detail, the faster we can help.</DialogDescription>
          </DialogHeader>
          <Field label="Subject" htmlFor="t-subject">
            <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required minLength={3} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" htmlFor="t-cat">
              <NativeSelect id="t-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Priority" htmlFor="t-pri">
              <NativeSelect id="t-pri" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High · work is blocked</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Message" htmlFor="t-msg">
            <Textarea id="t-msg" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={8000} rows={6} required />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={sending || subject.trim().length < 3 || !message.trim()}>
              {sending ? <Loader2 className="animate-spin" /> : null}
              Send ticket
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
