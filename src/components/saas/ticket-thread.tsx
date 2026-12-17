'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Lock, Send } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { fmtDateTime, Initials, StatusPill } from '@/components/saas/ui'
import { cn } from '@/lib/utils'

export interface ThreadMessage {
  id: string
  author_name: string | null
  author_kind: 'client' | 'staff' | 'system'
  body: string
  internal?: boolean
  created_at: string
}

/** Message list. Text is rendered as plain text (never HTML). */
export function TicketMessages({ messages, viewer }: { messages: ThreadMessage[]; viewer: 'client' | 'staff' }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  return (
    <div className="flex flex-col gap-4">
      {messages.map((m) => {
        const staff = m.author_kind === 'staff'
        const name = m.author_name || (staff ? 'Guardify team' : 'Client')
        return (
          <div key={m.id} className="flex gap-3">
            <Initials name={name} tone={staff ? 'purple' : 'teal'} size={34} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-semibold text-foreground">{name}</span>
                {m.internal ? (
                  <StatusPill tone="amber">Internal note</StatusPill>
                ) : staff && viewer === 'client' ? (
                  <StatusPill tone="purple">Guardify team</StatusPill>
                ) : null}
                <span className="text-xs text-muted-foreground">{fmtDateTime(m.created_at)}</span>
              </div>
              <div
                className={cn(
                  'mt-1.5 rounded-xl px-4 py-3 text-[13.5px] leading-relaxed break-words whitespace-pre-wrap text-foreground',
                  m.internal
                    ? 'bg-amber-50 text-amber-950 dark:bg-amber-500/15 dark:text-amber-100'
                    : staff
                      ? 'bg-primary-soft'
                      : 'border border-border bg-card',
                )}
              >
                {m.body}
              </div>
            </div>
          </div>
        )
      })}
      <div ref={end} />
    </div>
  )
}

export function TicketComposer({
  onSend,
  placeholder,
  allowInternal,
  disabled,
}: {
  onSend: (body: string, internal: boolean) => Promise<void>
  placeholder: string
  allowInternal?: boolean
  disabled?: boolean
}) {
  const [body, setBody] = useState('')
  const [internal, setInternal] = useState(false)
  const [sending, setSending] = useState(false)

  async function send() {
    if (!body.trim()) return
    setSending(true)
    try {
      await onSend(body, internal)
      setBody('')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {allowInternal ? (
        <div role="tablist" aria-label="Message type" className="flex gap-1">
          {[
            { id: false, label: 'Reply' },
            { id: true, label: 'Internal note' },
          ].map((t) => (
            <button
              key={String(t.id)}
              type="button"
              role="tab"
              aria-selected={internal === t.id}
              onClick={() => setInternal(t.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[12.5px] font-medium',
                internal === t.id ? 'bg-primary-soft font-semibold text-primary-text' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className={cn(
          'flex items-end gap-2 rounded-xl border p-2 pl-3',
          internal ? 'border-amber-300 bg-amber-50/60 dark:bg-amber-500/10' : 'border-border bg-card-2',
        )}
      >
        {internal ? <Lock className="mb-2.5 size-4 shrink-0 text-amber-600" aria-hidden /> : null}
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send()
          }}
          placeholder={internal ? 'Only Guardify staff will see this note' : placeholder}
          maxLength={8000}
          rows={2}
          disabled={disabled}
          aria-label={internal ? 'Internal note' : 'Reply'}
          className="min-h-10 flex-1 resize-none border-0 bg-transparent p-1 shadow-none focus-visible:ring-0"
        />
        <Button onClick={send} disabled={disabled || sending || !body.trim()} size="lg">
          {sending ? <Loader2 className="animate-spin" /> : <Send />}
          {internal ? 'Add note' : 'Send'}
        </Button>
      </div>
    </div>
  )
}
