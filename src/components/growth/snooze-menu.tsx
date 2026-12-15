'use client'

import { useEffect, useState } from 'react'
import { AlarmClock, AlarmClockOff } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'

import { createClient } from '@/lib/supabase/client'
import { snoozeUntil, type SnoozeOption } from '@/lib/growth/snooze'
import { cn } from '@/lib/utils'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const OPTIONS: SnoozeOption[] = ['1h', '3h', 'tomorrow', 'monday']

/** Hide a chat until later; it comes back by itself, or as soon as the customer writes. */
export function SnoozeMenu({
  conversationId,
  snoozedUntil,
  onChange,
}: {
  conversationId: string
  snoozedUntil: string | null | undefined
  onChange?: (until: string | null) => void
}) {
  const t = useTranslations('Growth.snooze')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const active = !!snoozedUntil && new Date(snoozedUntil).getTime() > now

  const set = async (until: Date | null) => {
    const value = until ? until.toISOString() : null
    const { error } = await createClient().from('conversations').update({ snoozed_until: value }).eq('id', conversationId)
    if (error) {
      toast.error(error.message)
      return
    }
    onChange?.(value)
    toast.success(
      until ? t('snoozedUntil', { when: until.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }) : t('unsnoozed'),
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('label')}
        title={active ? t('snoozedUntil', { when: new Date(snoozedUntil!).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }) : t('label')}
        className={cn(
          'inline-flex h-7 items-center justify-center gap-1 rounded-md px-2 text-xs transition-colors hover:bg-muted',
          active ? 'text-primary-text' : 'text-muted-foreground',
        )}
      >
        <AlarmClock className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">{active ? t("snoozed") : t("label")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="border-border bg-popover">
        {OPTIONS.map((o) => (
          <DropdownMenuItem key={o} onClick={() => set(snoozeUntil(o))} className="text-sm">
            {t(`options.${o}`)}
          </DropdownMenuItem>
        ))}
        {active ? (
          <>
            <DropdownMenuSeparator className="bg-border" />
            <DropdownMenuItem onClick={() => set(null)} className="text-sm">
              <AlarmClockOff className="size-3.5" />
              {t('unsnooze')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
