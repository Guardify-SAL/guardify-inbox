'use client'

import { ExternalLink, Receipt } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AnimatedValue } from '@/components/ui/animated-value'
import { formatMoney, useWhatsAppCosts } from '@/hooks/use-whatsapp-costs'
import { cn } from '@/lib/utils'
import { Skeleton } from './skeleton'

const CATEGORY_STYLE: Record<string, string> = {
  MARKETING: 'bg-primary',
  MARKETING_LITE: 'bg-primary',
  UTILITY: 'bg-brand-tapmetic',
  AUTHENTICATION: 'bg-chart-3',
  AUTHENTICATION_INTERNATIONAL: 'bg-chart-3',
  SERVICE: 'bg-chart-4',
}

const KNOWN = new Set(['MARKETING', 'MARKETING_LITE', 'UTILITY', 'AUTHENTICATION', 'AUTHENTICATION_INTERNATIONAL', 'SERVICE', 'REFERRAL_CONVERSION'])

/**
 * What Meta charged for WhatsApp messages in the selected period,
 * straight from Meta's Pricing Analytics. Admins and owners only;
 * renders nothing for other roles or when WhatsApp isn't connected.
 */
export function WhatsAppCostsCard({ days }: { days: number }) {
  const t = useTranslations('Dashboard.overview.costs')
  const locale = useLocale()
  const state = useWhatsAppCosts(days)

  if (state.status === 'hidden') return null

  return (
    <Card className="gi-lift">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
            <Receipt className="size-4" />
          </span>
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
        <CardAction>
          <a
            href="https://business.facebook.com/billing_hub/payment_activity"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
          >
            {t('metaBilling')}
            <ExternalLink className="size-3" />
          </a>
        </CardAction>
      </CardHeader>
      <CardContent>
        {state.status === 'loading' ? (
          <div className="space-y-3">
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : state.status === 'unavailable' ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('unavailable')}</p>
        ) : (
          <CostsBody data={state.data} locale={locale} t={t} />
        )}
      </CardContent>
    </Card>
  )
}

function CostsBody({
  data,
  locale,
  t,
}: {
  data: Extract<ReturnType<typeof useWhatsAppCosts>, { status: 'ok' }>['data']
  locale: string
  t: ReturnType<typeof useTranslations>
}) {
  const money = (n: number) => formatMoney(n, data.currency, locale)
  const maxCat = Math.max(...data.byCategory.map((c) => c.cost), 0)
  const maxDay = Math.max(...data.daily.map((d) => d.cost), 0)
  const showDaily = data.daily.length > 1

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-4">
        <div>
          <p className="text-[32px] leading-none font-bold tracking-tight tabular-nums">
            <AnimatedValue>{money(data.totalCost)}</AnimatedValue>
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">
            {t('messages', {
              paid: data.paidMessages.toLocaleString(locale),
              free: data.freeMessages.toLocaleString(locale),
            })}
          </p>
          {data.costPerPaidMessage != null ? (
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {t('perMessage', { price: money(data.costPerPaidMessage) })}
            </p>
          ) : null}
        </div>

        {data.byCategory.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('nothingYet')}</p>
        ) : (
          <ul className="gi-stagger space-y-3">
            {data.byCategory.map((c) => (
              <li key={c.category}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="font-semibold">
                    {KNOWN.has(c.category) ? t(`category.${c.category}`) : c.category}
                  </span>
                  <span className="tabular-nums">
                    <span className="font-bold">{money(c.cost)}</span>
                    <span className="ml-2 text-muted-foreground">
                      {t('categoryVolume', {
                        paid: c.paidVolume.toLocaleString(locale),
                        free: c.freeVolume.toLocaleString(locale),
                      })}
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('gi-grow-x h-2 rounded-full', CATEGORY_STYLE[c.category] ?? 'bg-muted-foreground')}
                    style={{ width: `${maxCat > 0 ? Math.max(2, (c.cost / maxCat) * 100) : 2}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col">
        {showDaily ? (
          <>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('perDay')}</p>
            <div className="flex h-36 items-end gap-1" role="img" aria-label={t('perDay')}>
              {data.daily.map((d, i) => (
                <div key={d.date} className="group relative flex h-full flex-1 items-end">
                  <div
                    className="gi-grow-y w-full rounded-t-[4px] bg-primary/80 transition-colors group-hover:bg-primary"
                    style={{
                      height: `${maxDay > 0 ? Math.max(d.cost > 0 ? 4 : 1, (d.cost / maxDay) * 100) : 1}%`,
                      animationDelay: `${Math.min(i * 20, 400)}ms`,
                    }}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md bg-foreground px-2 py-1 text-[11px] whitespace-nowrap text-background group-hover:block">
                    {new Date(d.date + 'T00:00:00Z').toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                    {' · '}
                    {money(d.cost)}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
        <p className="mt-auto pt-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('footnote')}</p>
      </div>
    </div>
  )
}
