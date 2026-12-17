'use client'

// Trial / renewal banner and Guardify announcements, shown above every
// page on inbox.guardify.cloud. Renders nothing on Guardify's own inbox.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Clock, Info, X } from 'lucide-react'

import { SAAS_MODE } from '@/lib/saas/mode'
import { cn } from '@/lib/utils'

interface Status {
  saas: boolean
  access?: { state: string; canUse: boolean; daysLeft: number | null; endsAt: string | null; planName: string | null }
  announcements: { id: string; title: string; body: string; style: 'info' | 'warning' | 'success' }[]
}

const DISMISS_KEY = 'gi-dismissed-announcements'

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(-50) : []
  } catch {
    return []
  }
}

export function PlanBanner() {
  const pathname = usePathname()
  const [status, setStatus] = useState<Status | null>(null)
  const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === 'undefined' ? [] : readDismissed()))

  useEffect(() => {
    if (!SAAS_MODE) return
    let cancelled = false
    fetch('/api/billing/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Status | null) => {
        if (!cancelled && d) setStatus(d)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Re-check when the user moves between pages (cheap, cached server-side).
  }, [pathname])

  if (!SAAS_MODE || !status?.saas) return null

  const dismiss = (id: string) => {
    const next = [...dismissed, id]
    setDismissed(next)
    try {
      window.localStorage.setItem(DISMISS_KEY, JSON.stringify(next.slice(-50)))
    } catch {
      /* private mode: dismiss for this visit only */
    }
  }

  const a = status.access
  let plan: { tone: 'red' | 'amber' | 'purple'; text: string } | null = null
  if (a) {
    if (a.state === 'expired') {
      plan = {
        tone: 'red',
        text: a.endsAt
          ? `Your plan ended on ${new Date(a.endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Your data is safe, but sending is paused until you choose a plan.`
          : 'Your plan is not active. Your data is safe, but sending is paused until you choose a plan.',
      }
    } else if (a.state === 'suspended' || a.state === 'canceled') {
      plan = { tone: 'red', text: 'This workspace is paused. Your data is safe. Contact Guardify to turn it back on.' }
    } else if (a.state === 'grace') {
      plan = { tone: 'amber', text: 'Your payment is overdue. Renew now so sending is not paused.' }
    } else if (a.state === 'trialing' && a.daysLeft != null && a.daysLeft <= 3) {
      plan = {
        tone: 'purple',
        text: `${a.daysLeft === 0 ? 'Your free trial ends today' : `${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left in your free trial`}. Choose a plan to keep everything running.`,
      }
    }
  }
  const announcements = status.announcements.filter((n) => !dismissed.includes(n.id))
  if (!plan && !announcements.length) return null
  const onBilling = pathname === '/settings'

  return (
    <div className="mb-4 flex flex-col gap-2">
      {plan ? (
        <div
          role="status"
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-[13.5px] font-semibold',
            plan.tone === 'red' && 'bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-200',
            plan.tone === 'amber' && 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
            plan.tone === 'purple' && 'bg-primary-soft text-primary-text',
          )}
        >
          {plan.tone === 'purple' ? <Clock className="size-[18px] shrink-0" /> : <AlertTriangle className="size-[18px] shrink-0" />}
          <span className="min-w-0 flex-1">{plan.text}</span>
          {!onBilling ? (
            <Link
              href="/settings?tab=billing"
              className="rounded-[10px] bg-primary px-3 py-1.5 text-[12.5px] font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover"
            >
              Choose a plan
            </Link>
          ) : null}
        </div>
      ) : null}
      {announcements.map((n) => {
        const Icon = n.style === 'warning' ? AlertTriangle : n.style === 'success' ? CheckCircle2 : Info
        return (
          <div
            key={n.id}
            role="status"
            className={cn(
              'flex items-start gap-3 rounded-xl px-4 py-3 text-[13px]',
              n.style === 'warning' && 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100',
              n.style === 'success' && 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100',
              n.style === 'info' && 'bg-primary-soft text-primary-text',
            )}
          >
            <Icon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{n.title}</p>
              {n.body ? <p className="mt-0.5 whitespace-pre-line opacity-90">{n.body}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(n.id)}
              aria-label="Dismiss"
              className="rounded-md p-1 opacity-70 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
