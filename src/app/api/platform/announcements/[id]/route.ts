import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { parseAnnouncement } from '@/lib/saas/announcements'
import { audit } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { UUID_RE } from '@/lib/saas/support'

/** PATCH /api/platform/announcements/:id — edit, publish or end an announcement. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
    const row = body.end_now === true ? { ends_at: new Date().toISOString() } : parseAnnouncement(body, true)
    if (typeof row === 'string') return NextResponse.json({ error: row }, { status: 400 })
    if (!Object.keys(row).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
    const { data, error } = await supabaseAdmin()
      .from('platform_announcements')
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (error) {
      console.error('[platform]', error.message)
      return NextResponse.json({ error: 'Could not save. Check the values and try again.' }, { status: 400 })
    }
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const what = body.end_now === true ? 'Ended' : row.published === true ? 'Published' : row.published === false ? 'Unpublished' : 'Edited'
    await audit(
      { userId: actor.userId, email: actor.email },
      { action: 'announcement.update', category: 'settings', summary: `${what} announcement "${data.title}"`, details: { announcement: id } },
      req,
    )
    return NextResponse.json(data)
  } catch (err) {
    return platformErrorResponse(err)
  }
}

/** DELETE /api/platform/announcements/:id — remove a draft (published ones are ended instead). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePlatformAdmin(req)
    const { id } = await params
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const { data, error } = await supabaseAdmin()
      .from('platform_announcements')
      .delete()
      .eq('id', id)
      .eq('published', false)
      .select('title')
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Only drafts can be deleted. End a published announcement instead.' }, { status: 409 })
    await audit(
      { userId: actor.userId, email: actor.email },
      { action: 'announcement.delete', category: 'settings', summary: `Deleted draft announcement "${data.title}"`, details: { announcement: id } },
      req,
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
