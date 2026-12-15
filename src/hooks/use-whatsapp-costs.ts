'use client'

import { useEffect, useState } from 'react'

import type { CostSummary } from '@/lib/whatsapp/pricing'

export type CostsState =
  | { status: 'loading' }
  | { status: 'hidden' } // not an admin, or WhatsApp not connected
  | { status: 'unavailable' }
  | { status: 'ok'; data: CostSummary }

const cache = new Map<number, Promise<CostsState>>()

function load(days: number): Promise<CostsState> {
  let p = cache.get(days)
  if (!p) {
    p = fetch(`/api/whatsapp/costs?days=${days}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return { status: 'hidden' } as const
        if (!res.ok) return { status: 'unavailable' } as const
        const body = (await res.json()) as { state: string } & CostSummary
        if (body.state === 'disconnected') return { status: 'hidden' } as const
        if (body.state !== 'ok') return { status: 'unavailable' } as const
        return { status: 'ok', data: body } as const
      })
      .catch(() => ({ status: 'unavailable' }) as const)
    cache.set(days, p)
    // Let the next visit refetch after the server cache window.
    window.setTimeout(() => cache.delete(days), 10 * 60 * 1000)
  }
  return p
}

/** What Meta charged for WhatsApp messages over the last `days` days. */
export function useWhatsAppCosts(days: number): CostsState {
  const [state, setState] = useState<{ days: number; value: CostsState } | null>(null)
  useEffect(() => {
    let cancelled = false
    load(days).then((value) => {
      if (!cancelled) setState({ days, value })
    })
    return () => {
      cancelled = true
    }
  }, [days])
  return state && state.days === days ? state.value : { status: 'loading' }
}

/** Money in the WABA currency; small per-message prices keep 4 decimals. */
export function formatMoney(amount: number, currency: string, locale?: string) {
  const small = Math.abs(amount) > 0 && Math.abs(amount) < 1
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: small ? 4 : 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(small ? 4 : 2)} ${currency}`
  }
}
