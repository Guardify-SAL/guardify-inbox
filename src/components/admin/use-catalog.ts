'use client'

import { useCallback, useEffect, useState } from 'react'

import { api } from '@/components/saas/ui'

export interface CatalogPlan {
  id: string
  name: string
  price_monthly: number | string | null
  max_members: number | null
}

/** Plans and the extra-seat price, for the payment dialog and pickers. */
export function useCatalog() {
  const [plans, setPlans] = useState<CatalogPlan[]>([])
  const [seatPrice, setSeatPrice] = useState(9)
  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      api<{ plans: CatalogPlan[] }>('/api/platform/plans'),
      api<{ extra_seat_price: number | string }>('/api/platform/settings'),
    ])
    setPlans(p.plans)
    setSeatPrice(Number(s.extra_seat_price ?? 9))
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the request resolves
    load().catch(() => undefined)
  }, [load])
  return { plans, seatPrice }
}
