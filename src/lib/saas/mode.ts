/**
 * Guardify Inbox runs in two places from the same code:
 *   - whatsapp.guardify.cloud: Guardify's own inbox (SaaS mode off)
 *   - inbox.guardify.cloud: the service sold to clients (SaaS mode on)
 *
 * With SaaS mode off, plans, trials, limits, the landing page and the
 * platform admin panel are all inactive, so the internal inbox behaves
 * exactly as before. Build-time flag (NEXT_PUBLIC_), set per site.
 */
export const SAAS_MODE = process.env.NEXT_PUBLIC_SAAS_MODE === 'true'

/** Public product name shown on the landing page and auth screens. */
export const PRODUCT_NAME = 'Guardify Inbox'
export const COMPANY_NAME = 'Guardify SAL'
