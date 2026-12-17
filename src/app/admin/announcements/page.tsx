'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, Info, Loader2, Megaphone, Save, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api, EmptyState, Field, fmtDateTime, NativeSelect, Panel, PanelHead, StatusPill } from '@/components/saas/ui'
import { cn } from '@/lib/utils'

interface Announcement {
  id: string
  title: string
  body: string
  style: 'info' | 'warning' | 'success'
  audience: 'all' | 'trial' | 'paying'
  starts_at: string
  ends_at: string | null
  published: boolean
  created_at: string
}

const AUDIENCE: Record<string, string> = { all: 'All clients', trial: 'Clients in trial', paying: 'Paying clients' }

/** <input type="datetime-local"> value in local time. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function stateOf(a: Announcement): { label: string; tone: 'green' | 'grey' | 'purple' | 'amber' } {
  const now = Date.now()
  if (!a.published) return { label: 'Draft', tone: 'grey' }
  if (a.ends_at && new Date(a.ends_at).getTime() <= now) return { label: 'Ended', tone: 'grey' }
  if (new Date(a.starts_at).getTime() > now) return { label: 'Scheduled', tone: 'purple' }
  return { label: 'Live', tone: 'green' }
}

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [workspaces, setWorkspaces] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [style, setStyle] = useState<Announcement['style']>('info')
  const [audience, setAudience] = useState<Announcement['audience']>('all')
  const [startsAt, setStartsAt] = useState(() => toLocalInput(new Date()))
  const [endsAt, setEndsAt] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const d = await api<{ announcements: Announcement[]; workspaces: number }>('/api/platform/announcements')
      setItems(d.announcements)
      setWorkspaces(d.workspaces)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function create(published: boolean) {
    setSaving(true)
    try {
      await api('/api/platform/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          body,
          style,
          audience,
          starts_at: startsAt ? new Date(startsAt).toISOString() : undefined,
          ends_at: endsAt ? new Date(endsAt).toISOString() : null,
          published,
        }),
      })
      toast.success(published ? 'Announcement published' : 'Draft saved')
      setTitle('')
      setBody('')
      setEndsAt('')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  async function act(a: Announcement, body: Record<string, unknown>, method: 'PATCH' | 'DELETE' = 'PATCH') {
    try {
      await api(`/api/platform/announcements/${a.id}`, method === 'DELETE' ? { method } : { method, body: JSON.stringify(body) })
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update')
    }
  }

  const Icon = style === 'warning' ? AlertTriangle : style === 'success' ? CheckCircle2 : Info

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <Panel className="flex flex-col gap-4">
        <PanelHead title="New announcement" sub="Shows as a banner at the top of every page in the chosen workspaces" />
        <Field label="Title" htmlFor="an-title">
          <Input id="an-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Scheduled maintenance on Sunday" />
        </Field>
        <Field label="Message" htmlFor="an-body">
          <Textarea id="an-body" value={body} maxLength={1000} rows={4} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Show to" htmlFor="an-aud">
            <NativeSelect id="an-aud" value={audience} onChange={(e) => setAudience(e.target.value as Announcement['audience'])}>
              {Object.entries(AUDIENCE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Style" htmlFor="an-style">
            <NativeSelect id="an-style" value={style} onChange={(e) => setStyle(e.target.value as Announcement['style'])}>
              <option value="info">Information</option>
              <option value="warning">Warning</option>
              <option value="success">Good news</option>
            </NativeSelect>
          </Field>
          <Field label="Show from" htmlFor="an-start">
            <Input id="an-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label="Show until (optional)" htmlFor="an-end">
            <Input id="an-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-[12.5px] font-semibold">Preview</p>
          <div
            className={cn(
              'flex items-start gap-3 rounded-xl px-4 py-3 text-[13px]',
              style === 'warning' && 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100',
              style === 'success' && 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100',
              style === 'info' && 'bg-primary-soft text-primary-text',
            )}
          >
            <Icon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{title || 'Your title'}</p>
              {body ? <p className="mt-0.5 whitespace-pre-line opacity-90">{body}</p> : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" disabled={saving || !title.trim()} onClick={() => create(false)}>
            <Save /> Save draft
          </Button>
          <Button size="lg" disabled={saving || !title.trim()} onClick={() => create(true)}>
            {saving ? <Loader2 className="animate-spin" /> : <Megaphone />}
            Publish{audience === 'all' ? ` to ${workspaces} workspace${workspaces === 1 ? '' : 's'}` : ''}
          </Button>
        </div>
      </Panel>

      <Panel>
        <PanelHead title="All announcements" />
        {!items ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" aria-label="Loading" />
        ) : items.length === 0 ? (
          <EmptyState icon={Megaphone} title="Nothing published yet" />
        ) : (
          <ul className="flex flex-col">
            {items.map((a) => {
              const st = stateOf(a)
              return (
                <li key={a.id} className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{a.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {AUDIENCE[a.audience]} · {fmtDateTime(a.starts_at)}
                        {a.ends_at ? ` → ${fmtDateTime(a.ends_at)}` : ''}
                      </p>
                    </div>
                    <StatusPill tone={st.tone}>{st.label}</StatusPill>
                  </div>
                  <div className="flex gap-2">
                    {!a.published ? (
                      <>
                        <Button size="sm" onClick={() => act(a, { published: true })}>
                          Publish
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => act(a, {}, 'DELETE')} aria-label={`Delete ${a.title}`}>
                          <Trash2 /> Delete
                        </Button>
                      </>
                    ) : st.label !== 'Ended' ? (
                      <Button size="sm" variant="outline" onClick={() => act(a, { end_now: true })}>
                        End now
                      </Button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
