'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import {
  BellRing,
  Copy,
  ExternalLink,
  FileBarChart,
  Loader2,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Star,
  UserCheck,
  ClipboardList,
} from 'lucide-react'
import { useTranslations } from 'next-intl'

import { useAuth } from '@/hooks/use-auth'
import { usePushNotifications } from '@/hooks/use-push-notifications'
import { createClient } from '@/lib/supabase/client'
import { hasMinRole } from '@/lib/auth/roles'
import type { PublicGrowthSettings } from '@/lib/growth/settings'
import { WEEKLY_REPORT_TEMPLATE } from '@/lib/growth/weekly-report-template'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { SettingsPanelHead } from './settings-panel-head'
import { SAAS_MODE } from '@/lib/saas/mode'

type Patch = Partial<Record<string, unknown>>

// Public address of this deployment (Shopify webhook URL shown to admins).
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://whatsapp.guardify.cloud'

function Section({
  icon,
  title,
  description,
  children,
  right,
}: {
  icon: ReactNode
  title: string
  description: ReactNode
  children?: ReactNode
  right?: ReactNode
}) {
  return (
    <Card className="gi-lift">
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary">{icon}</span>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base font-bold">{title}</CardTitle>
            <CardDescription className="mt-0.5">{description}</CardDescription>
          </div>
          {right}
        </div>
      </CardHeader>
      {children ? <CardContent className="space-y-4">{children}</CardContent> : null}
    </Card>
  )
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[13px] font-semibold">{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function GrowthSettingsPanel() {
  const t = useTranslations('Growth.settings')
  const { accountId, accountRole } = useAuth()
  const isAdmin = accountRole ? hasMinRole(accountRole, 'admin') : false
  const [s, setS] = useState<PublicGrowthSettings | null>(null)
  const [members, setMembers] = useState<{ user_id: string; full_name: string | null; email: string | null }[]>([])
  const [saving, setSaving] = useState<string | null>(null)
  const [draft, setDraft] = useState<Patch>({})
  const [flowState, setFlowState] = useState<{ state: string; flow?: { status?: string }; error?: string } | null>(null)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)
  const push = usePushNotifications()

  const load = useCallback(async () => {
    const res = await fetch('/api/growth/settings')
    if (res.ok) setS(await res.json())
  }, [])

  useEffect(() => {
    load()
    if (!accountId) return
    createClient()
      .from('profiles')
      .select('user_id, full_name, email, account_role')
      .eq('account_id', accountId)
      .then(({ data }) => setMembers((data ?? []).filter((m) => m.account_role !== 'viewer')))
  }, [load, accountId])

  useEffect(() => {
    if (!isAdmin) return
    fetch('/api/growth/order-form').then(async (r) => r.ok && setFlowState(await r.json()))
    createClient()
      .from('message_templates')
      .select('status')
      .eq('name', WEEKLY_REPORT_TEMPLATE.name)
      .limit(1)
      .then(({ data }) => setTemplateStatus((data?.[0]?.status as string | undefined) ?? null))
  }, [isAdmin])

  const val = <K extends keyof PublicGrowthSettings>(k: K): PublicGrowthSettings[K] | undefined =>
    (k in draft ? (draft[k as string] as PublicGrowthSettings[K]) : s?.[k])

  const save = async (key: string, patch: Patch) => {
    setSaving(key)
    try {
      const res = await fetch('/api/growth/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Save failed')
      setS(body)
      setDraft((d) => {
        const next = { ...d }
        for (const k of Object.keys(patch)) delete next[k]
        return next
      })
      toast.success(t('saved'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(null)
    }
  }

  const toggle = (k: keyof PublicGrowthSettings) => (
    <Switch
      checked={Boolean(val(k))}
      disabled={!isAdmin || !s || saving !== null}
      onCheckedChange={(v) => save(String(k), { [k]: v })}
      aria-label={String(k)}
    />
  )
  const text = (k: string, placeholder?: string, type = 'text') => (
    <Input
      type={type}
      value={(k in draft ? (draft[k] as string) : ((s as Record<string, unknown> | null)?.[k] as string | null)) ?? ''}
      placeholder={placeholder}
      disabled={!isAdmin}
      onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
      className="h-10 rounded-[10px]"
    />
  )
  const saveBtn = (key: string, fields: string[]) => {
    const patch = Object.fromEntries(fields.filter((f) => f in draft).map((f) => [f, draft[f]]))
    if (!isAdmin || Object.keys(patch).length === 0) return null
    return (
      <Button size="sm" onClick={() => save(key, patch)} disabled={saving !== null}>
        {saving === key ? <Loader2 className="size-3.5 animate-spin" /> : null}
        {t('save')}
      </Button>
    )
  }

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value).catch(() => {})
    toast.success(t('copied'))
  }

  const setupOrderForm = async () => {
    setSaving('order')
    try {
      const res = await fetch('/api/growth/order-form', { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Setup failed')
      toast.success(t('order.published'))
      await load()
      setFlowState({ state: 'ok', flow: { status: 'PUBLISHED' } })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(null)
    }
  }

  const submitReportTemplate = async () => {
    setSaving('template')
    try {
      const res = await fetch('/api/whatsapp/templates/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(WEEKLY_REPORT_TEMPLATE),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Submit failed')
      setTemplateStatus(body.template?.status ?? 'PENDING')
      toast.success(t('report.templateSubmitted'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(null)
    }
  }

  const shopifyUrl = accountId ? `${SITE}/api/integrations/shopify/${accountId}` : ''
  const phones = (val('weekly_report_phones') as string[] | undefined) ?? []

  return (
    <div className="gi-stagger space-y-4">
      <SettingsPanelHead title={t('title')} description={t('description')} />

      {/* Phone notifications — every user, this device */}
      <Section
        icon={<Smartphone className="size-4" />}
        title={t('phone.title')}
        description={t('phone.description')}
        right={
          push.state === 'on' ? (
            <Button size="sm" variant="outline" onClick={push.disable}>{t('phone.turnOff')}</Button>
          ) : push.state === 'off' ? (
            <Button size="sm" onClick={push.enable}>
              <BellRing className="size-3.5" />
              {t('phone.turnOn')}
            </Button>
          ) : null
        }
      >
        <p className="text-sm">
          {push.state === 'on'
            ? t('phone.on')
            : push.state === 'denied'
              ? t('phone.denied')
              : push.state === 'unsupported'
                ? t('phone.unsupported')
                : push.state === 'unconfigured'
                  ? t('phone.unconfigured')
                  : push.state === 'loading'
                    ? t('loading')
                    : t('phone.off')}
        </p>
        {push.error ? <p className="text-sm text-status-critical">{push.error}</p> : null}
        <div className="grid gap-2 rounded-xl bg-muted p-3 text-[13px] sm:grid-cols-2">
          <p><span className="font-semibold">iPhone:</span> {t('phone.ios')}</p>
          <p><span className="font-semibold">Android:</span> {t('phone.android')}</p>
        </div>
      </Section>

      {!isAdmin ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{t('adminOnly')}</p>
      ) : !s ? (
        <div className="gi-skeleton h-40 rounded-2xl" />
      ) : (
        <>
          {/* Order form (Tapmetic's card order form; Guardify's own inbox only) */}
          {!SAAS_MODE && (
          <Section
            icon={<ClipboardList className="size-4" />}
            title={t('order.title')}
            description={t('order.description')}
            right={
              <Button size="sm" variant={s.order_flow_id ? 'outline' : 'default'} onClick={setupOrderForm} disabled={saving !== null}>
                {saving === 'order' ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {s.order_flow_id ? t('order.republish') : t('order.setup')}
              </Button>
            }
          >
            <p className="text-sm">
              {s.order_flow_id
                ? t('order.ready', { status: flowState?.flow?.status ?? '…' })
                : t('order.notReady')}
            </p>
            {flowState?.state === 'error' ? <p className="text-sm text-status-critical">{flowState.error}</p> : null}
          </Section>
          )}

          {/* Ratings */}
          <Section icon={<Star className="size-4" />} title={t('csat.title')} description={t('csat.description')} right={toggle('csat_enabled')}>
            <Field label={t('csat.question')} hint={t('csat.questionHint')}>
              {text('csat_question', 'Thanks for chatting with us! How was our help today?')}
            </Field>
            {saveBtn('csat', ['csat_question'])}
          </Section>

          {/* Auto-assign */}
          <Section icon={<UserCheck className="size-4" />} title={t('assign.title')} description={t('assign.description')} right={toggle('auto_assign_enabled')}>
            {!SAAS_MODE && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(['assign_tapmetic_to', 'assign_guardify_to'] as const).map((k) => (
                <Field key={k} label={t(k === 'assign_tapmetic_to' ? 'assign.tapmetic' : 'assign.guardify')}>
                  <select
                    className="h-10 w-full rounded-[10px] border border-input bg-card px-3 text-sm"
                    value={(val(k) as string | null) ?? ''}
                    onChange={(e) => save(k, { [k]: e.target.value || null })}
                    disabled={saving !== null}
                  >
                    <option value="">{t('assign.roundRobin')}</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>{m.full_name || m.email}</option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            )}
            <p className="text-xs text-muted-foreground">{t('assign.hint')}</p>
          </Section>

          {/* Catalog */}
          <Section icon={<ShoppingBag className="size-4" />} title={t('catalog.title')} description={t('catalog.description')} right={toggle('catalog_enabled')}>
            <Field label={t('catalog.thumbnail')} hint={t('catalog.thumbnailHint')}>
              {text('catalog_thumbnail_retailer_id', 'metal_gold')}
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              {saveBtn('catalog', ['catalog_thumbnail_retailer_id'])}
              <a
                className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
                href="https://business.facebook.com/commerce"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('catalog.commerceManager')} <ExternalLink className="size-3" />
              </a>
            </div>
          </Section>

          {/* Shopify */}
          <Section icon={<ShoppingCart className="size-4" />} title={t('shopify.title')} description={t('shopify.description')} right={toggle('shopify_enabled')}>
            <Field label={t('shopify.webhookUrl')} hint={t('shopify.webhookHint')}>
              <div className="flex gap-2">
                <Input readOnly value={shopifyUrl} className="h-10 rounded-[10px] font-mono text-xs" />
                <Button size="sm" variant="outline" className="h-10" onClick={() => copy(shopifyUrl)} aria-label={t('copy')}>
                  <Copy className="size-3.5" />
                </Button>
              </div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('shopify.shop')}>{text('shopify_shop_domain', 'tapmetic.myshopify.com')}</Field>
              <Field label={t('shopify.secret')} hint={s.shopify_has_secret ? t('shopify.secretSaved') : t('shopify.secretHint')}>
                {text('shopify_webhook_secret', s.shopify_has_secret ? '••••••••' : '', 'password')}
              </Field>
              <Field label={t('shopify.orderTemplate')}>{text('shopify_order_template')}</Field>
              <Field label={t('shopify.shippedTemplate')}>{text('shopify_shipped_template')}</Field>
              <Field label={t('shopify.deliveryDays')}>{text('shopify_delivery_days', '2-3')}</Field>
            </div>
            {saveBtn('shopify', [
              'shopify_shop_domain',
              'shopify_webhook_secret',
              'shopify_order_template',
              'shopify_shipped_template',
              'shopify_delivery_days',
            ])}
          </Section>

          {/* Weekly report */}
          <Section icon={<FileBarChart className="size-4" />} title={t('report.title')} description={t('report.description')} right={toggle('weekly_report_enabled')}>
            <Field label={t('report.phones')} hint={t('report.phonesHint')}>
              <Input
                value={'weekly_report_phones_text' in draft ? (draft.weekly_report_phones_text as string) : phones.join(', ')}
                placeholder="+961 3 123 456"
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    weekly_report_phones_text: e.target.value,
                    weekly_report_phones: e.target.value.split(/[,\n]/).map((p) => p.trim()).filter(Boolean),
                  }))
                }
                className="h-10 rounded-[10px]"
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              {'weekly_report_phones' in draft ? (
                <Button
                  size="sm"
                  disabled={saving !== null}
                  onClick={async () => {
                    await save('report', { weekly_report_phones: draft.weekly_report_phones })
                    setDraft((d) => {
                      const next = { ...d }
                      delete next.weekly_report_phones_text
                      return next
                    })
                  }}
                >
                  {t('save')}
                </Button>
              ) : null}
              <span className="text-sm">
                {t('report.template', { status: templateStatus ?? t('report.notSubmitted') })}
              </span>
              {!templateStatus || templateStatus === 'REJECTED' ? (
                <Button size="sm" variant="outline" onClick={submitReportTemplate} disabled={saving !== null}>
                  {saving === 'template' ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  {t('report.submitTemplate')}
                </Button>
              ) : null}
            </div>
          </Section>
        </>
      )}
    </div>
  )
}
