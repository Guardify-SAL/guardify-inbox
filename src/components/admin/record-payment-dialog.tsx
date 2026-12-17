'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, Field, IconTile, METHOD_LABEL, money, NativeSelect } from '@/components/saas/ui'
import { addMonths } from '@/lib/saas/access'
import { CreditCard } from 'lucide-react'

export interface PaymentTarget {
  accountId: string
  accountName: string
  planId: string
  status: string
  currentPeriodEnd: string | null
  extraSeats: number
  aiAddon: boolean
  /** Pre-fill from a client's plan request. */
  request?: { kind: string; plan_id: string; extra_seats: number | null; months: number; method: string | null; ai_addon: boolean } | null
}

interface Plan {
  id: string
  name: string
  price_monthly: number | string | null
}

export function RecordPaymentDialog({
  target,
  plans,
  seatPrice,
  onClose,
  onDone,
}: {
  target: PaymentTarget | null
  plans: Plan[]
  seatPrice: number
  onClose: () => void
  onDone: () => void
}) {
  const [planId, setPlanId] = useState('')
  const [months, setMonths] = useState(1)
  const [extraSeats, setExtraSeats] = useState(0)
  const [aiAddon, setAiAddon] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank')
  const [reference, setReference] = useState('')
  const [saving, setSaving] = useState(false)
  const [idemKey, setIdemKey] = useState('')

  useEffect(() => {
    if (!target) return
    setIdemKey(crypto.randomUUID())
    const r = target.request
    const seats = r?.kind === 'seats' ? target.extraSeats + (r.extra_seats ?? 0) : target.extraSeats
    const plan = r?.kind === 'plan' ? r.plan_id : target.planId
    setPlanId(plan)
    setMonths(r?.months ?? 1)
    setExtraSeats(seats)
    setAiAddon(r?.kind === 'ai' ? true : target.aiAddon)
    setMethod(r?.method ?? 'bank')
    setReference('')
    const p = plans.find((x) => x.id === plan)
    const price = p?.price_monthly != null ? (Number(p.price_monthly) + seats * seatPrice) * (r?.months ?? 1) : ''
    setAmount(price === '' ? '' : String(price))
  }, [target, plans, seatPrice])

  const plan = plans.find((p) => p.id === planId)
  const expected = plan?.price_monthly != null ? (Number(plan.price_monthly) + extraSeats * seatPrice) * months : null
  const until = useMemo(() => {
    if (!target) return null
    const base = target.status === 'active' && target.currentPeriodEnd && new Date(target.currentPeriodEnd) > new Date() ? new Date(target.currentPeriodEnd) : new Date()
    return addMonths(base, months)
  }, [target, months])

  async function save() {
    if (!target) return
    const n = Number(amount)
    if (!Number.isFinite(n) || n < 0 || n > 99_999_999 || amount.trim() === '') {
      toast.error('Enter the amount received')
      return
    }
    setSaving(true)
    try {
      await api(`/api/platform/accounts/${target.accountId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: n,
          months,
          method,
          reference: reference || undefined,
          plan_id: planId,
          extra_seats: extraSeats,
          ai_addon: aiAddon,
          idempotency_key: idemKey,
        }),
      })
      toast.success(`Payment recorded. ${target.accountName} is active.`)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not record the payment')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <IconTile icon={CreditCard} tone="green" size="lg" />
            <div>
              <DialogTitle>Record payment</DialogTitle>
              <DialogDescription>{target?.accountName}{target?.request ? ' · from their plan request' : ''}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Plan" htmlFor="rp-plan">
            <NativeSelect id="rp-plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.price_monthly == null ? 'custom' : `${money(p.price_monthly)}/mo`}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Months" htmlFor="rp-months">
            <NativeSelect id="rp-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              {[1, 2, 3, 6, 12, 24].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Amount received (USD)" htmlFor="rp-amount" hint={expected != null ? `Expected ${money(expected)}` : 'Custom price'}>
            <Input id="rp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Method" htmlFor="rp-method">
            <NativeSelect id="rp-method" value={method} onChange={(e) => setMethod(e.target.value)}>
              {Object.entries(METHOD_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reference" htmlFor="rp-ref">
            <Input id="rp-ref" value={reference} maxLength={200} onChange={(e) => setReference(e.target.value)} placeholder="Receipt or transfer number" />
          </Field>
          <Field label="Extra seats" htmlFor="rp-seats">
            <Input
              id="rp-seats"
              type="number"
              min={0}
              max={500}
              value={extraSeats}
              onChange={(e) => setExtraSeats(Math.max(0, Math.min(500, Number(e.target.value) || 0)))}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-foreground">
          <input type="checkbox" checked={aiAddon} onChange={(e) => setAiAddon(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          AI add-on on
        </label>
        <div className="flex flex-col gap-1.5 rounded-xl bg-primary-soft px-4 py-3 text-[13px] text-primary-text">
          <span className="flex items-center gap-2 font-semibold">
            <Check className="size-4" /> Plan becomes active until {until?.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          <span className="flex items-center gap-2">
            <Check className="size-4" /> Open plan requests from this client are closed
          </span>
        </div>
        <DialogFooter>
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button size="lg" onClick={save} disabled={saving || !planId}>
            {saving ? <Loader2 className="animate-spin" /> : <Check />} Record & activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
