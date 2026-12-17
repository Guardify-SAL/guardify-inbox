'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Building2,
  ChevronLeft,
  CreditCard,
  FileCheck2,
  FileClock,
  Headphones,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'

import { Initials } from '@/components/saas/ui'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

interface Me {
  name: string
  email: string | null
  counts: { requests: number; tickets: number }
}

const NAV: { label: string | null; items: { href: string; label: string; icon: LucideIcon; badge?: keyof Me['counts'] }[] }[] = [
  { label: null, items: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard }] },
  {
    label: 'Business',
    items: [
      { href: '/admin/clients', label: 'Clients', icon: Building2 },
      { href: '/admin/requests', label: 'Plan requests', icon: FileCheck2, badge: 'requests' },
      { href: '/admin/payments', label: 'Payments', icon: CreditCard },
      { href: '/admin/plans', label: 'Plans & pricing', icon: Star },
    ],
  },
  {
    label: 'Support',
    items: [
      { href: '/admin/tickets', label: 'Support tickets', icon: Headphones, badge: 'tickets' },
      { href: '/admin/announcements', label: 'Announcements', icon: Megaphone },
    ],
  },
  {
    label: 'Platform',
    items: [
      { href: '/admin/settings', label: 'Settings', icon: Settings },
      { href: '/admin/audit', label: 'Audit log', icon: FileClock },
    ],
  },
]

const TITLES: [string, string, string][] = [
  ['/admin/clients/', 'Client', 'Workspace details'],
  ['/admin/clients', 'Clients', 'Every client workspace and its plan'],
  ['/admin/requests', 'Plan requests', 'Clients asking to start or change a plan'],
  ['/admin/payments', 'Payments', 'Money received from clients'],
  ['/admin/plans', 'Plans & pricing', 'What clients see on the website and in Plan & billing'],
  ['/admin/tickets', 'Support tickets', 'Questions and problems from clients'],
  ['/admin/announcements', 'Announcements', 'Show a message inside every client workspace'],
  ['/admin/settings', 'Settings', 'Trial, payments and support contacts'],
  ['/admin/audit', 'Audit log', 'Every admin and billing action, permanently recorded'],
  ['/admin', 'Admin console', 'Guardify Inbox · all client workspaces'],
]

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [open, setOpen] = useState(false)

  const loadMe = useCallback(() => {
    fetch('/api/platform/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Me | null) => d && setMe(d))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    loadMe()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    setOpen(false)
  }, [pathname, loadMe])

  const [, title, sub] = TITLES.find(([p]) => pathname === p || pathname.startsWith(p)) ?? TITLES[TITLES.length - 1]
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href))

  async function signOut() {
    await createClient().auth.signOut()
    router.push('/login')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <button
        type="button"
        aria-label="Close menu"
        onClick={() => setOpen(false)}
        className={cn(
          'fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity lg:hidden',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      />
      <aside
        aria-label="Admin navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200',
          open ? 'translate-x-0' : '-translate-x-full',
          'lg:static lg:w-62 lg:translate-x-0',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Image src="/brand/guardify-logo.png" alt="Guardify" width={34} height={34} className="h-8 w-8" priority />
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-bold text-foreground">Guardify</span>
              <span className="text-[11px] font-medium text-muted-foreground">Admin console</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((g, gi) => (
            <div key={g.label ?? gi} className={cn(gi > 0 && 'mt-4')}>
              {g.label ? (
                <p className="px-2.5 pb-1.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-foreground/80 uppercase">{g.label}</p>
              ) : null}
              <ul className="flex flex-col gap-0.5">
                {g.items.map((it) => {
                  const active = isActive(it.href)
                  const count = it.badge && me ? me.counts[it.badge] : 0
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-sm font-medium transition-colors lg:py-2',
                          active ? 'bg-primary-soft font-semibold text-primary-text' : 'text-sidebar-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        <it.icon className={cn('size-[18px]', active ? 'text-primary' : 'text-muted-foreground')} />
                        <span className="flex-1">{it.label}</span>
                        {count ? (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
                            {count > 99 ? '99+' : count}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-border p-3">
          <Link
            href="/dashboard"
            className="flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-sm font-medium text-sidebar-foreground hover:bg-muted"
          >
            <ChevronLeft className="size-[18px] text-muted-foreground" /> Back to my inbox
          </Link>
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-[68px] shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-7">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold text-foreground sm:text-xl">{title}</h1>
            <p className="hidden truncate text-[12.5px] text-muted-foreground sm:block">{sub}</p>
          </div>
          {me ? (
            <div className="flex items-center gap-2.5">
              <Initials name={me.name} size={36} />
              <div className="hidden leading-tight sm:block">
                <p className="text-[13.5px] font-semibold text-foreground">{me.name}</p>
                <p className="text-[11.5px] text-muted-foreground">Guardify staff</p>
              </div>
              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                className="ml-1 flex size-9 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          ) : null}
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-7">
          <div key={pathname} className="gi-route mx-auto max-w-[1240px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
