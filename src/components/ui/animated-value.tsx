'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

const NUMBER = /-?\d[\d,]*(?:\.\d+)?/

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Counts the first number inside an already-formatted value up from 0
 * ("$1,240" → $0 … $1,240, "6m 20s" → 0m … 6m), keeping the original
 * prefix, suffix, thousands separators and decimals. Anything that is
 * not a plain string or number renders unchanged.
 */
export function AnimatedValue({ children, duration = 800 }: { children: ReactNode; duration?: number }) {
  const text = typeof children === 'number' ? String(children) : typeof children === 'string' ? children : null
  const match = text ? NUMBER.exec(text) : null
  const [shown, setShown] = useState<string | null>(text)
  const fromRef = useRef(0)

  useEffect(() => {
    if (!text || !match) {
      setShown(text)
      return
    }
    const token = match[0]
    const target = Number(token.replace(/,/g, ''))
    const decimals = token.includes('.') ? token.split('.')[1].length : 0
    const grouped = token.includes(',')
    const format = (n: number) => {
      const fixed = n.toFixed(decimals)
      if (!grouped) return fixed
      const [int, dec] = fixed.split('.')
      return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec ? `.${dec}` : '')
    }
    const render = (n: number) => text.slice(0, match.index) + format(n) + text.slice(match.index + token.length)

    const from = fromRef.current
    fromRef.current = target
    if (prefersReducedMotion() || from === target) {
      setShown(text)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setShown(p >= 1 ? text : render(from + (target - from) * eased))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, duration])

  if (text == null) return <>{children}</>
  return <>{shown ?? text}</>
}
