import { NextResponse } from 'next/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { getT } from '@/lib/i18n/translate'

const t = getT('Api')

type Params = { params: Promise<{ id: string }> }

/**
 * DELETE /api/conversations/[id]  (admin+)
 *
 * Permanently deletes one conversation and everything that only lives in
 * it: its messages, reactions and notifications (ON DELETE CASCADE).
 * Records that matter on their own are kept and simply unlinked: deals
 * (unlinked here first, since their foreign key would otherwise block the
 * delete), orders, ratings, flow runs, AI usage and message charges (all
 * ON DELETE SET NULL). The contact is kept too.
 *
 * Runs through the RLS-scoped client, so a conversation outside the
 * caller's account simply isn't found (404). Hiding a chat, the
 * reversible option, is a plain `hidden_at` update from the inbox.
 */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')

    const limit = checkRateLimit(`conversation-delete:${userId}`, RATE_LIMITS.send)
    if (!limit.success) return rateLimitResponse(limit)

    const { id } = await params

    const { data: conv, error: convErr } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', id)
      .eq('account_id', accountId)
      .maybeSingle()
    if (convErr) {
      console.error('[conversations DELETE] lookup error:', convErr)
      return NextResponse.json({ error: t('common.failedToLoadConversation') }, { status: 500 })
    }
    if (!conv) {
      return NextResponse.json({ error: t('common.conversationNotFound') }, { status: 404 })
    }

    // Keep the deals; only drop their link to this chat.
    const { error: dealErr } = await supabase
      .from('deals')
      .update({ conversation_id: null })
      .eq('conversation_id', id)
      .eq('account_id', accountId)
    if (dealErr) {
      console.error('[conversations DELETE] unlink deals error:', dealErr)
      return NextResponse.json({ error: t('conversations.deleteFailed') }, { status: 500 })
    }

    const { error: delErr } = await supabase
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('account_id', accountId)
    if (delErr) {
      console.error('[conversations DELETE] delete error:', delErr)
      return NextResponse.json({ error: t('conversations.deleteFailed') }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
