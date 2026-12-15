import { NextResponse, type NextRequest } from 'next/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { decrypt } from '@/lib/whatsapp/encryption'
import { getPricingAnalytics } from '@/lib/whatsapp/meta-api'
import { readPricingPoints, summarizeCosts } from '@/lib/whatsapp/pricing'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'

// Meta's analytics lag by a few hours, so a 10-minute private cache is plenty.
const CACHE_HEADERS = { 'Cache-Control': 'private, max-age=600' }
const ALLOWED_DAYS = new Set([1, 7, 30, 90])
/** Rates are averaged over this lookback so a quiet week still has a price. */
const RATE_LOOKBACK_DAYS = 90

/**
 * GET /api/whatsapp/costs?days=7
 * What Meta charged for WhatsApp messages in the period, by category,
 * plus per-category rates for estimating broadcasts. Admins and owners
 * only (spend is business-sensitive). Read-only: no database writes.
 */
export async function GET(req: NextRequest) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')

    const limit = checkRateLimit(`whatsapp-costs:${userId}`, RATE_LIMITS.whatsappHealth)
    if (!limit.success) return rateLimitResponse(limit)

    const requested = Number(req.nextUrl.searchParams.get('days') ?? 7)
    const days = ALLOWED_DAYS.has(requested) ? requested : 7

    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('waba_id, access_token, status')
      .eq('account_id', accountId)
      .maybeSingle()

    if (!config || config.status !== 'connected' || !config.waba_id) {
      return NextResponse.json({ state: 'disconnected' }, { headers: CACHE_HEADERS })
    }

    const nowUnix = Math.floor(Date.now() / 1000)
    // Align to the start of the next UTC day so today's partial day is included.
    const end = Math.ceil(nowUnix / 86_400) * 86_400
    const start = end - RATE_LOOKBACK_DAYS * 86_400

    try {
      const { currency, body } = await getPricingAnalytics({
        wabaId: config.waba_id,
        accessToken: decrypt(config.access_token),
        start,
        end,
      })
      const summary = summarizeCosts(readPricingPoints(body), {
        days,
        nowUnix: end,
        currency: currency ?? 'USD',
      })
      return NextResponse.json({ state: 'ok', ...summary }, { headers: CACHE_HEADERS })
    } catch (err) {
      console.error('[whatsapp/costs] lookup failed:', err instanceof Error ? err.message : err)
      return NextResponse.json({ state: 'unavailable' }, { headers: CACHE_HEADERS })
    }
  } catch (err) {
    return toErrorResponse(err)
  }
}
