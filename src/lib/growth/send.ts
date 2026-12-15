import type { SupabaseClient } from '@supabase/supabase-js'

import { loadAccountMetaCredentials } from '@/lib/flows/meta-send'
import { persistBotMessage, resolveEngineRecipient, sendWithPhoneVariants } from '@/lib/whatsapp/engine-send'
import type { MetaSendResult } from '@/lib/whatsapp/meta-api'

/**
 * Shared plumbing for the growth features' outbound messages (order
 * form, catalog, rating request, thank-you): resolve the recipient in
 * this account, send with the account's credentials (retrying phone
 * variants like every other engine send) and store the message in the
 * thread as a bot message so agents see it.
 */
export async function growthSend(
  db: SupabaseClient,
  args: { accountId: string; conversationId: string; contactId: string; previewText: string },
  send: (creds: { phoneNumberId: string; accessToken: string }, to: string) => Promise<MetaSendResult>,
): Promise<string> {
  const recipient = await resolveEngineRecipient(db, args)
  const creds = await loadAccountMetaCredentials(db as never, args.accountId)
  const waMessageId = await sendWithPhoneVariants(db, recipient, async (to) => (await send(creds, to)).messageId)
  await persistBotMessage(db, {
    accountId: args.accountId,
    conversationId: args.conversationId,
    row: { content_type: 'text', content_text: args.previewText, message_id: waMessageId, status: 'sent' },
    lastMessageText: args.previewText,
  })
  return waMessageId
}

export { withinServiceWindow } from './window'
