import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { getVapidKeys } from '@/lib/growth/push-keys'

/** The public Web Push key (created on first use; see push-keys.ts). */
export async function GET() {
  const keys = await getVapidKeys(supabaseAdmin())
  return NextResponse.json({ key: keys?.publicKey ?? null }, { headers: { 'Cache-Control': 'private, max-age=300' } })
}
