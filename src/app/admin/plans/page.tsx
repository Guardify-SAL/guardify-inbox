'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Clock, Loader2, Save, Sparkles, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api, Field, IconTile, NativeSelect, Panel } from '@/components/saas/ui'
import type { PlanRow } from '@/lib/saas/access'

interface Settings {
  trial_days: number
  trial_plan_id: string
  extra_seat_price: number | string
  ai_addon_price: number | string
  ai_addon_note: string
}

const FLAGS: [keyof PlanRow, string][] = [
  ['broadcasts_enabled', 'Broadcasts'],
  ['automations_enabled', 'Automations'],
  ['flows_enabled', 'Chatbot menus (flows)'],
  ['api_enabled', 'API & webhooks'],
  ['integrations_enabled', 'ERP & CRM integrations'],
]

type Draft = PlanRow & { featuresText: string }

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Draft[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [original, setOriginal] = useState<string>('')

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([api<{ plans: PlanRow[] }>('/api/platform/plans'), api<Settings>('/api/platform/settings')])
      const drafts = p.plans.map((x) => ({ ...x, featuresText: x.features.join('\n') }))
      setPlans(drafts)
      setSettings(s)
      setOriginal(JSON.stringify({ drafts, s }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load plans')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const update = (id: string, patch: Partial<Draft>) => setPlans((ps) => ps?.map((p) => (p.id === id ? { ...p, ...patch } : p)) ?? null)

  async function saveAll() {
    if (!plans || !settings) return
    setSaving(true)
    try {
      const before = JSON.parse(original) as { drafts: Draft[]; s: Settings }
      for (const p of plans) {
        const old = before.drafts.find((o) => o.id === p.id)
        if (old && JSON.stringify(old) === JSON.stringify(p)) continue
        await api('/api/platform/plans', {
          method: 'PUT',
          body: JSON.stringify({
            id: p.id,
            name: p.name,
            tagline: p.tagline ?? '',
            price_monthly: p.price_monthly === '' || p.price_monthly == null ? null : Number(p.price_monthly),
            max_members: p.max_members === null || (p.max_members as unknown) === '' ? null : Number(p.max_members),
            broadcasts_enabled: p.broadcasts_enabled,
            automations_enabled: p.automations_enabled,
            flows_enabled: p.flows_enabled,
            api_enabled: p.api_enabled,
            integrations_enabled: p.integrations_enabled,
            is_public: p.is_public,
            features: p.featuresText.split('\n'),
          }),
        })
      }
      if (JSON.stringify(before.s) !== JSON.stringify(settings)) {
        await api('/api/platform/settings', {
          method: 'PUT',
          body: JSON.stringify({
            trial_days: Number(settings.trial_days),
            trial_plan_id: settings.trial_plan_id,
            extra_seat_price: Number(settings.extra_seat_price),
            ai_addon_price: Number(settings.ai_addon_price),
            ai_addon_note: settings.ai_addon_note,
          }),
        })
      }
      toast.success('Prices saved')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  if (!plans || !settings) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-[13px] text-muted-foreground">
          Changes apply to new sign-ups and renewals. A client with a custom price keeps it until you change it on their page.
        </p>
        <Button size="lg" onClick={saveAll} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save changes
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((p) => (
          <Panel key={p.id} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label={`${p.id} name`}
                value={p.name}
                maxLength={60}
                onChange={(e) => update(p.id, { name: e.target.value })}
                className="h-9 flex-1 border-transparent px-1 text-[16px] font-bold shadow-none hover:border-border"
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Public
                <Switch checked={p.is_public} onCheckedChange={(v: boolean) => update(p.id, { is_public: v })} aria-label={`${p.name} public`} />
              </label>
            </div>
            <Field label="Tagline" htmlFor={`tag-${p.id}`}>
              <Input id={`tag-${p.id}`} value={p.tagline ?? ''} maxLength={200} onChange={(e) => update(p.id, { tagline: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price / month (USD)" htmlFor={`price-${p.id}`} hint="Empty = custom">
                <Input
                  id={`price-${p.id}`}
                  inputMode="decimal"
                  value={p.price_monthly ?? ''}
                  onChange={(e) => update(p.id, { price_monthly: e.target.value === '' ? null : e.target.value })}
                />
              </Field>
              <Field label="Seats included" htmlFor={`seats-${p.id}`} hint="Empty = unlimited">
                <Input
                  id={`seats-${p.id}`}
                  inputMode="numeric"
                  value={p.max_members ?? ''}
                  onChange={(e) => update(p.id, { max_members: e.target.value === '' ? null : (Number(e.target.value) as number) })}
                />
              </Field>
            </div>
            <p className="text-[12.5px] font-semibold">Features</p>
            {FLAGS.map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-3 text-[13px] text-foreground/85">
                {label}
                <Switch checked={!!p[k]} onCheckedChange={(v: boolean) => update(p.id, { [k]: v } as Partial<Draft>)} aria-label={`${p.name} ${label}`} />
              </label>
            ))}
            <Field label="Bullet points on the pricing page" htmlFor={`feat-${p.id}`} hint="One per line, up to 15">
              <Textarea id={`feat-${p.id}`} rows={6} value={p.featuresText} onChange={(e) => update(p.id, { featuresText: e.target.value })} />
            </Field>
          </Panel>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <IconTile icon={Users} />
            <div>
              <p className="text-sm font-bold">Extra seat</p>
              <p className="text-xs text-muted-foreground">Added on top of any plan</p>
            </div>
          </div>
          <Field label="USD per seat per month" htmlFor="seat-price">
            <Input id="seat-price" inputMode="decimal" value={settings.extra_seat_price} onChange={(e) => setSettings({ ...settings, extra_seat_price: e.target.value })} />
          </Field>
        </Panel>
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <IconTile icon={Sparkles} />
            <div>
              <p className="text-sm font-bold">AI add-on</p>
              <p className="text-xs text-muted-foreground">The client connects their own AI key</p>
            </div>
          </div>
          <Field label="Platform fee (USD / month)" htmlFor="ai-price">
            <Input id="ai-price" inputMode="decimal" value={settings.ai_addon_price} onChange={(e) => setSettings({ ...settings, ai_addon_price: e.target.value })} />
          </Field>
          <Field label="What clients read" htmlFor="ai-note">
            <Textarea id="ai-note" rows={3} maxLength={500} value={settings.ai_addon_note} onChange={(e) => setSettings({ ...settings, ai_addon_note: e.target.value })} />
          </Field>
        </Panel>
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <IconTile icon={Clock} />
            <div>
              <p className="text-sm font-bold">Free trial</p>
              <p className="text-xs text-muted-foreground">Every new workspace starts here</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Days" htmlFor="trial-days">
              <Input id="trial-days" type="number" min={0} max={90} value={settings.trial_days} onChange={(e) => setSettings({ ...settings, trial_days: Number(e.target.value) })} />
            </Field>
            <Field label="On plan" htmlFor="trial-plan">
              <NativeSelect id="trial-plan" value={settings.trial_plan_id} onChange={(e) => setSettings({ ...settings, trial_plan_id: e.target.value })}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </Panel>
      </div>
    </div>
  )
}
