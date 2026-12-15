'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Megaphone, Star, Wallet } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { formatDistanceToNowStrict } from 'date-fns'

import { createClient } from '@/lib/supabase/client'
import { csatStats } from '@/lib/growth/csat'
import { adPerformance, type AdRow, type AdLeadInput } from '@/lib/growth/ads'
import { AnimatedValue } from '@/components/ui/animated-value'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/dashboard/skeleton'

interface Unpaid {
  id: string
  title: string
  value: number | null
  currency: string | null
  updated_at: string | null
  conversation_id: string | null
  contacts: { name: string | null; phone: string } | null
}

/** Overview row: unpaid orders, ads that bring buyers, customer ratings. */
export function GrowthInsights({ days }: { days: number }) {
  const t = useTranslations('Growth.insights')
  const [unpaid, setUnpaid] = useState<Unpaid[] | null>(null)
  const [ads, setAds] = useState<AdRow[] | null>(null)
  const [scores, setScores] = useState<number[] | null>(null)

  useEffect(() => {
    const db = createClient()
    const since = new Date(Date.now() - days * 86_400_000).toISOString()
    let cancelled = false
    Promise.all([
      db
        .from('deals')
        .select('id, title, value, currency, updated_at, conversation_id, contacts(name, phone), pipeline_stages!inner(name)')
        .ilike('pipeline_stages.name', 'awaiting payment%')
        .order('updated_at', { ascending: true })
        .limit(20),
      db
        .from('contacts')
        .select('id, referral_source, referral_received_at, deals(value, pipeline_stages(name))')
        .not('referral_source', 'is', null)
        .gte('referral_received_at', since)
        .limit(2000),
      db.from('csat_ratings').select('score').gte('created_at', since).limit(5000),
    ]).then(([u, a, r]) => {
      if (cancelled) return
      setUnpaid((u.data ?? []) as unknown as Unpaid[])
      setAds(adPerformance((a.data ?? []) as unknown as AdLeadInput[]))
      setScores(r.error ? [] : ((r.data ?? []) as { score: number }[]).map((x) => x.score))
    })
    return () => {
      cancelled = true
    }
  }, [days])

  const unpaidTotal = (unpaid ?? []).reduce((a, d) => a + Number(d.value ?? 0), 0)
  const rating = csatStats(scores ?? [])

  return (
    <div className="gi-stagger grid grid-cols-1 gap-5 lg:grid-cols-3">
      {/* Unpaid orders */}
      <Card className="gi-lift">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <Icon tone="warn"><Wallet className="size-4" /></Icon>
            {t('unpaid.title')}
          </CardTitle>
          <CardDescription>{t('unpaid.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          {unpaid == null ? (
            <Skeleton className="h-24 w-full" />
          ) : unpaid.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t('unpaid.none')}</p>
          ) : (
            <>
              <p className="text-2xl font-bold tabular-nums">
                <AnimatedValue>{`$${unpaidTotal.toLocaleString()}`}</AnimatedValue>
                <span className="ml-2 text-sm font-medium text-muted-foreground">{t('unpaid.count', { count: unpaid.length })}</span>
              </p>
              <ul className="mt-3 divide-y divide-border">
                {unpaid.slice(0, 5).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={d.conversation_id ? `/inbox?c=${d.conversation_id}` : '/pipelines'}
                      className="group flex items-center gap-3 py-2.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{d.contacts?.name || d.contacts?.phone || d.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {d.title}
                          {d.updated_at ? ` · ${t('unpaid.waiting', { time: formatDistanceToNowStrict(new Date(d.updated_at)) })}` : ''}
                        </span>
                      </span>
                      <span className="text-sm font-bold tabular-nums">${Number(d.value ?? 0).toLocaleString()}</span>
                      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {/* Ads */}
      <Card className="gi-lift">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <Icon><Megaphone className="size-4" /></Icon>
            {t('ads.title')}
          </CardTitle>
          <CardDescription>{t('ads.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          {ads == null ? (
            <Skeleton className="h-24 w-full" />
          ) : ads.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t('ads.none')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">{t('ads.ad')}</th>
                  <th className="pb-2 text-right font-medium">{t('ads.leads')}</th>
                  <th className="pb-2 text-right font-medium">{t('ads.buyers')}</th>
                  <th className="pb-2 text-right font-medium">{t('ads.revenue')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ads.slice(0, 6).map((r) => (
                  <tr key={r.key}>
                    <td className="max-w-[10rem] truncate py-2 pr-2 font-semibold" title={r.label}>
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{r.label}</a>
                      ) : (
                        r.label
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">{r.leads}</td>
                    <td className="py-2 text-right tabular-nums">
                      {r.buyers}
                      <span className="ml-1 text-xs text-muted-foreground">{r.leads ? `${Math.round((r.buyers / r.leads) * 100)}%` : ''}</span>
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">${r.revenue.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Ratings */}
      <Card className="gi-lift">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <Icon tone="good"><Star className="size-4" /></Icon>
            {t('ratings.title')}
          </CardTitle>
          <CardDescription>{t('ratings.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          {scores == null ? (
            <Skeleton className="h-24 w-full" />
          ) : rating.count === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t('ratings.none')}</p>
          ) : (
            <div className="space-y-3">
              <p className="text-2xl font-bold tabular-nums">
                <AnimatedValue>{`${rating.average}`}</AnimatedValue>
                <span className="text-base text-muted-foreground"> / 5</span>
                <span className="ml-2 text-sm font-medium text-muted-foreground">{t('ratings.count', { count: rating.count })}</span>
              </p>
              {[5, 3, 1].map((score) => {
                const n = (scores ?? []).filter((s) => s === score).length
                const pct = rating.count ? Math.round((n / rating.count) * 100) : 0
                return (
                  <div key={score} className="flex items-center gap-2 text-xs">
                    <span className="w-24 shrink-0 whitespace-nowrap">{t(`ratings.score${score}`)}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`gi-grow-x h-2 rounded-full ${score === 5 ? 'bg-status-good' : score === 3 ? 'bg-status-warning' : 'bg-status-critical'}`}
                        style={{ width: `${Math.max(pct, n ? 3 : 0)}%` }}
                      />
                    </div>
                    <span className="w-9 text-right tabular-nums text-muted-foreground">{pct}%</span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Icon({ children, tone }: { children: React.ReactNode; tone?: 'warn' | 'good' }) {
  const cls =
    tone === 'warn'
      ? 'bg-status-warning/12 text-status-warning'
      : tone === 'good'
        ? 'bg-status-good/12 text-status-good'
        : 'bg-primary-soft text-primary'
  return <span className={`flex size-8 items-center justify-center rounded-[10px] ${cls}`}>{children}</span>
}
