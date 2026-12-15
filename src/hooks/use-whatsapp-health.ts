'use client'

import { useEffect, useState } from 'react'

import type { PhoneHealth } from '@/lib/whatsapp/phone-health'

// One shared request per page load: the sidebar footer and the
// Overview chip both read the number's health, so they share this
// in-flight promise instead of calling /api/whatsapp/health twice.
let cached: Promise<PhoneHealth | null> | null = null
let cachedAt = 0
const TTL_MS = 5 * 60 * 1000

function load(): Promise<PhoneHealth | null> {
  if (!cached || Date.now() - cachedAt > TTL_MS) {
    cachedAt = Date.now()
    cached = fetch('/api/whatsapp/health')
      .then((res) => (res.ok ? (res.json() as Promise<PhoneHealth>) : null))
      .catch(() => null)
  }
  return cached
}

export function useWhatsAppHealth(): PhoneHealth | null {
  const [health, setHealth] = useState<PhoneHealth | null>(null)
  useEffect(() => {
    let cancelled = false
    load().then((h) => {
      if (!cancelled) setHealth(h)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return health
}
