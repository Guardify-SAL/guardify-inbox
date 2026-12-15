import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'

/** POST: save this device's push subscription for the signed-in user. */
export async function POST(req: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('viewer')
    const body = (await req.json().catch(() => null)) as {
      endpoint?: unknown
      keys?: { p256dh?: unknown; auth?: unknown }
    } | null
    const endpoint = typeof body?.endpoint === 'string' && body.endpoint.startsWith('https://') ? body.endpoint : null
    const p256dh = typeof body?.keys?.p256dh === 'string' ? body.keys.p256dh : null
    const auth = typeof body?.keys?.auth === 'string' ? body.keys.auth : null
    if (!endpoint || !p256dh || !auth) return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 })
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        account_id: accountId,
        endpoint: endpoint.slice(0, 2000),
        p256dh: p256dh.slice(0, 200),
        auth: auth.slice(0, 100),
        user_agent: (req.headers.get('user-agent') ?? '').slice(0, 300),
      },
      { onConflict: 'endpoint' },
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** DELETE: stop notifications on this device. */
export async function DELETE(req: Request) {
  try {
    const { supabase, userId } = await requireRole('viewer')
    const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null
    if (typeof body?.endpoint !== 'string') return NextResponse.json({ error: 'endpoint required' }, { status: 400 })
    await supabase.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
