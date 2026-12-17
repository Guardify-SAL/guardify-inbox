import { NextResponse } from 'next/server'

import { SAAS_MODE } from '@/lib/saas/mode'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { readMetaErrorMessage } from '@/lib/growth/errors'
import { buildOrderFlowJson, ORDER_FLOW_NAME } from '@/lib/growth/order-form'
import { decrypt } from '@/lib/whatsapp/encryption'
import { createAndPublishFlow, getFlowStatus } from '@/lib/whatsapp/meta-api'

async function credentials(accountId: string) {
  const db = supabaseAdmin()
  const { data } = await db.from('whatsapp_config').select('waba_id, access_token').eq('account_id', accountId).maybeSingle()
  if (!data?.waba_id || !data.access_token) return null
  return { db, wabaId: data.waba_id as string, accessToken: decrypt(data.access_token as string) }
}

/** GET: status of the order form on Meta (admins). */
export async function GET() {
  // Tapmetic's card order form exists only on Guardify's own inbox.
  if (SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  try {
    const { accountId } = await requireRole('admin')
    const c = await credentials(accountId)
    if (!c) return NextResponse.json({ state: 'not_connected' })
    const { data: s } = await c.db.from('growth_settings').select('order_flow_id').eq('account_id', accountId).maybeSingle()
    if (!s?.order_flow_id) return NextResponse.json({ state: 'not_setup' })
    try {
      const flow = await getFlowStatus({ flowId: s.order_flow_id, accessToken: c.accessToken })
      return NextResponse.json({ state: 'ok', flow })
    } catch (err) {
      return NextResponse.json({ state: 'error', error: readMetaErrorMessage(err) })
    }
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** POST: create and publish the Tapmetic order form on Meta, then remember its id (admins). */
export async function POST() {
  // Tapmetic's card order form exists only on Guardify's own inbox.
  if (SAAS_MODE) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  try {
    const { accountId } = await requireRole('admin')
    const c = await credentials(accountId)
    if (!c) return NextResponse.json({ error: 'Connect WhatsApp first.' }, { status: 409 })
    let created: { id: string; validationErrors: unknown[] }
    try {
      created = await createAndPublishFlow({
        wabaId: c.wabaId,
        accessToken: c.accessToken,
        name: `${ORDER_FLOW_NAME} ${new Date().toISOString().slice(0, 10)}`,
        categories: ['LEAD_GENERATION'],
        flowJson: buildOrderFlowJson(),
      })
    } catch (err) {
      return NextResponse.json({ error: readMetaErrorMessage(err) }, { status: 502 })
    }
    if (created.validationErrors.length > 0) {
      return NextResponse.json({ error: 'Meta rejected the form', validation_errors: created.validationErrors }, { status: 422 })
    }
    const { error } = await c.db.from('growth_settings').upsert(
      {
        account_id: accountId,
        order_flow_id: created.id,
        order_flow_published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'account_id' },
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, flow_id: created.id })
  } catch (err) {
    return toErrorResponse(err)
  }
}
