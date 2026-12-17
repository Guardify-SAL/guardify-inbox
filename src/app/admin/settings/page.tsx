'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Save } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api, Field, METHOD_LABEL, Panel, PanelHead } from '@/components/saas/ui'

interface Settings {
  grace_days: number
  support_email: string | null
  support_whatsapp: string | null
  support_reply_hours: number
  payment_instructions: string
  payment_methods: string[]
  signups_enabled: boolean
}

export default function AdminSettingsPage() {
  const [s, setS] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      setS(await api<Settings>('/api/platform/settings'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    if (!s) return
    setSaving(true)
    try {
      await api('/api/platform/settings', {
        method: 'PUT',
        body: JSON.stringify({
          grace_days: Number(s.grace_days),
          support_email: s.support_email ?? '',
          support_whatsapp: s.support_whatsapp ?? '',
          support_reply_hours: Number(s.support_reply_hours),
          payment_instructions: s.payment_instructions,
          payment_methods: s.payment_methods,
          signups_enabled: s.signups_enabled,
        }),
      })
      toast.success('Settings saved')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  if (!s) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }

  const toggleMethod = (m: string) =>
    setS({ ...s, payment_methods: s.payment_methods.includes(m) ? s.payment_methods.filter((x) => x !== m) : [...s.payment_methods, m] })

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Panel className="flex flex-col gap-4">
        <PanelHead title="Sign-ups" />
        <label className="flex items-center justify-between gap-4 text-[13.5px]">
          <span>
            <span className="font-semibold">Allow new sign-ups</span>
            <span className="block text-xs text-muted-foreground">When off, the sign-up page tells visitors to contact Guardify.</span>
          </span>
          <Switch checked={s.signups_enabled} onCheckedChange={(v: boolean) => setS({ ...s, signups_enabled: v })} aria-label="Allow new sign-ups" />
        </label>
        <Field label="Grace period after a missed payment (days)" htmlFor="grace" hint="Sending keeps working for this many days after the paid period ends.">
          <Input id="grace" type="number" min={0} max={30} value={s.grace_days} onChange={(e) => setS({ ...s, grace_days: Number(e.target.value) })} className="max-w-32" />
        </Field>
      </Panel>

      <Panel className="flex flex-col gap-4">
        <PanelHead title="Payments" sub="What clients see in Plan & billing" />
        <div>
          <p className="mb-2 text-[12.5px] font-semibold">Accepted methods</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(METHOD_LABEL).map(([k, v]) => (
              <label key={k} className="flex items-center gap-2 rounded-[10px] border border-border px-3 py-2 text-[13px]">
                <input type="checkbox" checked={s.payment_methods.includes(k)} onChange={() => toggleMethod(k)} className="size-4 accent-[var(--primary)]" />
                {v}
              </label>
            ))}
          </div>
        </div>
        <Field label="Payment instructions" htmlFor="pay-ins" hint="Bank details, Whish number, where to send the receipt.">
          <Textarea id="pay-ins" rows={5} maxLength={3000} value={s.payment_instructions} onChange={(e) => setS({ ...s, payment_instructions: e.target.value })} />
        </Field>
      </Panel>

      <Panel className="flex flex-col gap-4">
        <PanelHead title="Support" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Support email" htmlFor="sup-email">
            <Input id="sup-email" type="email" value={s.support_email ?? ''} onChange={(e) => setS({ ...s, support_email: e.target.value })} />
          </Field>
          <Field label="Support WhatsApp" htmlFor="sup-wa">
            <Input id="sup-wa" value={s.support_whatsapp ?? ''} onChange={(e) => setS({ ...s, support_whatsapp: e.target.value })} placeholder="+961 …" />
          </Field>
          <Field label="Reply target (hours)" htmlFor="sup-hours">
            <Input id="sup-hours" type="number" min={1} max={168} value={s.support_reply_hours} onChange={(e) => setS({ ...s, support_reply_hours: Number(e.target.value) })} />
          </Field>
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button size="lg" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save settings
        </Button>
      </div>
    </div>
  )
}
