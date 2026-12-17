'use client'

// Seat counter for Settings › Team members (inbox.guardify.cloud only).

import { useEffect, useState } from 'react'
import Link from 'next/link'

import { Panel, Progress, StatusPill } from '@/components/saas/ui'
import { SAAS_MODE } from '@/lib/saas/mode'

interface Seats {
  used: number
  limit: number | null
  pendingInvites: number
}

export function SeatUsage({ refreshKey }: { refreshKey?: unknown }) {
  const [seats, setSeats] = useState<Seats | null>(null)
  const [plan, setPlan] = useState<string | null>(null)

  useEffect(() => {
    if (!SAAS_MODE) return
    fetch('/api/billing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.seats) {
          setSeats(d.seats)
          setPlan(d.access?.planName ?? null)
        }
      })
      .catch(() => undefined)
  }, [refreshKey])

  if (!SAAS_MODE || !seats || seats.limit == null) return null
  const full = seats.used >= seats.limit
  return (
    <Panel className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-[16px] font-bold text-foreground">
            {seats.used} of {seats.limit} seats used
          </p>
          {full ? <StatusPill tone="amber">Plan limit reached</StatusPill> : null}
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {plan ? `${plan} plan includes ${seats.limit} seats. ` : ''}Pending invites count as seats.
        </p>
        <div className="mt-2.5 max-w-md">
          <Progress value={seats.used / seats.limit} tone={full ? 'amber' : 'purple'} label="Seats used" />
        </div>
      </div>
      <Link
        href="/settings?tab=billing"
        className="inline-flex h-9 items-center rounded-[10px] bg-primary-soft px-3.5 text-[13px] font-semibold text-primary-text hover:bg-primary-soft-2"
      >
        Add seats
      </Link>
    </Panel>
  )
}
