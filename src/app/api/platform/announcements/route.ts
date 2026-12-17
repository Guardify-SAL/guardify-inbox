import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { audit } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { parseAnnouncement } from '@/lib/saas/announcements'

/** GET /api/platform/announcements — all announcements, newest first. */
export async function GET() {
  try {
    await requirePlatformAdmin()
    const { data, error } = await supabaseAdmin()
      .from('platform_announcements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw error
    const { count } = await supabaseAdmin().from('accounts').select('id', { count: 'exact', head: true })
    return NextResponse.json({ announcements: data ?? [], workspaces: count ?? 0 })
  } catch (err) {
    return platformErrorResponse(err)
  }
}

/** POST /api/platform/announcements — create (draft or published). */
export async function POST(req: Request) {
  try {
    const actor = await requirePlatformAdmin(req)
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    const row = parseAnnouncement(body, false)
    if (typeof row === 'string') return NextResponse.json({ error: row }, { status: 400 })
    const { data, error } = await supabaseAdmin()
      .from('platform_announcements')
      .insert({ ...row, created_by: actor.userId })
      .select('*')
      .single()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Could not save. Check the values and try again.' }, { status: 400 })
    }
    await audit(
      { userId: actor.userId, email: actor.email },
      {
        action: data.published ? 'announcement.publish' : 'announcement.draft',
        category: 'settings',
        summary: `${data.published ? 'Published' : 'Saved draft'} announcement "${data.title}"`,
        details: { announcement: data.id, audience: data.audience },
      },
      req,
    )
    return NextResponse.json(data, { status: 201 })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
