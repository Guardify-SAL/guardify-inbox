'use client'

/**
 * Small building blocks for the SaaS screens (billing, support, admin
 * console), matching the approved Redesign v1: white 16px cards with a
 * 1px border, lavender icon tiles, pill statuses, dark active tabs.
 */
import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export type Tone = 'green' | 'amber' | 'red' | 'purple' | 'teal' | 'grey' | 'blue'

const TONES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  purple: 'bg-primary-soft text-primary-text',
  teal: 'bg-brand-tapmetic-soft text-brand-tapmetic-fg',
  grey: 'bg-muted text-muted-foreground',
  blue: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
}
const DOTS: Record<Tone, string> = {
  green: 'bg-emerald-600',
  amber: 'bg-amber-600',
  red: 'bg-red-600',
  purple: 'bg-primary',
  teal: 'bg-brand-tapmetic',
  grey: 'bg-muted-foreground',
  blue: 'bg-sky-600',
}

export function StatusPill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      <span aria-hidden className={cn('size-1.5 rounded-full', DOTS[tone])} />
      {children}
    </span>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80">{children}</span>
}

export function Panel({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border border-border bg-card p-5 shadow-card', className)} {...props} />
}

export function PanelHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-bold text-foreground">{title}</h3>
        {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
      </div>
      {right}
    </div>
  )
}

export function IconTile({ icon: Icon, tone = 'purple', size = 'md' }: { icon: LucideIcon; tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'sm' && 'size-[30px] rounded-[9px]',
        size === 'md' && 'size-9 rounded-[10px]',
        size === 'lg' && 'size-11 rounded-xl',
        TONES[tone],
      )}
    >
      <Icon className={size === 'lg' ? 'size-5' : 'size-4'} />
    </span>
  )
}

export function Kpi({
  label,
  icon,
  value,
  note,
  tone = 'grey',
}: {
  label: string
  icon: LucideIcon
  value: ReactNode
  note?: ReactNode
  tone?: 'up' | 'down' | 'warn' | 'grey'
}) {
  return (
    <Panel className="p-[18px]">
      <div className="flex items-center gap-2">
        <IconTile icon={icon} size="sm" />
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
      </div>
      <div className="mt-2.5 text-[28px] leading-tight font-bold tracking-tight text-foreground tabular-nums">{value}</div>
      {note ? (
        <div
          className={cn(
            'mt-1 text-xs font-semibold',
            tone === 'up' && 'text-emerald-600',
            tone === 'down' && 'text-red-600',
            tone === 'warn' && 'text-amber-600',
            tone === 'grey' && 'font-normal text-muted-foreground',
          )}
        >
          {note}
        </div>
      ) : null}
    </Panel>
  )
}

export function Progress({ value, tone = 'purple', label }: { value: number; tone?: 'purple' | 'amber' | 'red' | 'green'; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          tone === 'purple' && 'bg-primary',
          tone === 'amber' && 'bg-amber-500',
          tone === 'red' && 'bg-red-500',
          tone === 'green' && 'bg-emerald-500',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

/** Dark-active pill tabs from Redesign v1. */
export function PillTabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string; count?: number | null }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((it) => {
        const active = it.id === value
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-[10px] border px-3.5 text-[13px] font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              active ? 'border-transparent bg-foreground text-background' : 'border-border bg-card text-foreground hover:bg-muted',
            )}
          >
            {it.label}
            {it.count != null ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px] font-bold',
                  active ? 'bg-background/20 text-background' : 'bg-muted text-muted-foreground',
                )}
              >
                {it.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export function NativeSelect({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-10 w-full rounded-[10px] border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[12.5px] font-semibold text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function Initials({ name, tone = 'purple', size = 32 }: { name: string; tone?: 'purple' | 'teal' | 'grey'; size?: number }) {
  const ini =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || '?'
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full text-xs font-bold',
        tone === 'purple' && 'bg-primary-soft text-primary-text',
        tone === 'teal' && 'bg-brand-tapmetic-soft text-brand-tapmetic-fg',
        tone === 'grey' && 'bg-muted text-muted-foreground',
      )}
    >
      {ini}
    </span>
  )
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <IconTile icon={Icon} size="lg" />
      <p className="mt-1 text-sm font-semibold text-foreground">{title}</p>
      {children ? <div className="max-w-sm text-sm text-muted-foreground">{children}</div> : null}
    </div>
  )
}

/** Simple data table with the v1 header row. */
export function DataTable({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto rounded-2xl border border-border bg-card shadow-card', className)}>
      <table className="w-full min-w-[640px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-card-2 text-left">
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 text-xs font-bold text-muted-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-t [&>tr]:border-border [&>tr>td]:px-4 [&>tr>td]:py-3">{children}</tbody>
      </table>
    </div>
  )
}

export function fmtDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', opts)
}

export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)} d ago`
  return fmtDate(iso, { day: 'numeric', month: 'short' })
}

export function money(n: number | string | null | undefined, currency = 'USD') {
  if (n === null || n === undefined || n === '') return '—'
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: v % 1 === 0 ? 0 : 2 }).format(v)
}

/** fetch JSON with a readable error. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...(init.headers ?? {}) } : init?.headers,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export const ACCESS_LABEL: Record<string, { label: string; tone: Tone }> = {
  trialing: { label: 'Trial', tone: 'purple' },
  active: { label: 'Active', tone: 'green' },
  grace: { label: 'Grace period', tone: 'amber' },
  expired: { label: 'Expired', tone: 'red' },
  suspended: { label: 'Suspended', tone: 'grey' },
  canceled: { label: 'Canceled', tone: 'grey' },
  unlimited: { label: 'Unlimited', tone: 'green' },
}

export const TICKET_STATUS_LABEL: Record<string, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'purple' },
  pending: { label: 'Waiting on you', tone: 'amber' },
  solved: { label: 'Solved', tone: 'green' },
  closed: { label: 'Closed', tone: 'grey' },
}

export const PRIORITY_LABEL: Record<string, { label: string; tone: Tone }> = {
  low: { label: 'Low', tone: 'grey' },
  normal: { label: 'Normal', tone: 'blue' },
  high: { label: 'High', tone: 'red' },
  urgent: { label: 'Urgent', tone: 'red' },
}

export const CATEGORY_LABEL: Record<string, string> = {
  billing: 'Billing',
  setup: 'Setup',
  whatsapp: 'WhatsApp',
  bug: 'Something broken',
  feature: 'Feature request',
  question: 'Question',
}

export const METHOD_LABEL: Record<string, string> = {
  whish: 'Whish',
  omt: 'OMT',
  bank: 'Bank transfer',
  cash: 'Cash',
  card: 'Card',
  other: 'Other',
}
