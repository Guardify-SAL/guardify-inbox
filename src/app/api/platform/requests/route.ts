import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'

/** GET /api/platform/requests — open plan / renewal requests from clients, newest first. */
export async function GET() {
  try {
    await requirePlatformAdmin()
    const db = supabaseAdmin()
    const { data, error } = await db
      .from('upgrade_requests')
      .select('*, accounts(name)')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
    return NextResponse.json({ requests: data ?? [] })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
