import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { AdminShell } from '@/components/admin/admin-shell'
import { SAAS_MODE } from '@/lib/saas/mode'
import { isPlatformAdmin } from '@/lib/saas/platform-admin'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Admin console · Guardify Inbox',
  robots: { index: false, follow: false, nocache: true },
}

/**
 * Guardify admin console. Checked on the server before anything renders:
 * it does not exist on Guardify's own inbox, and anyone who is not
 * Guardify staff gets a plain 404 (no hint that the page exists).
 * Every API it calls checks again.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!SAAS_MODE) notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const ok = await isPlatformAdmin(user.id)
  if (!ok) notFound()
  return <AdminShell>{children}</AdminShell>
}
