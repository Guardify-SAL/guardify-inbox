import { NextResponse } from 'next/server'

import { supabaseAdmin } from '@/lib/flows/admin-client'
import { maskIp } from '@/lib/saas/audit'
import { platformErrorResponse, requirePlatformAdmin } from '@/lib/saas/platform-admin'
import { UUID_RE } from '@/lib/saas/support'

const CATEGORIES = ['billing', 'access', 'plans', 'support', 'security', 'settings', 'other']

/** Neutralise spreadsheet formulas and quote a CSV cell. */
function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replaceAll('"', '""')}"`
}

/**
 * GET /api/platform/audit?category=&q=&account=&before=<id>&format=csv
 * Read-only view of the append-only audit log.
 */
export async function GET(req: Request) {
  try {
    await requirePlatformAdmin()
    const url = new URL(req.url)
    const csv = url.searchParams.get('format') === 'csv'
    const category = url.searchParams.get('category')
    const account = url.searchParams.get('account')
    const before = Number(url.searchParams.get('before'))
    const search = (url.searchParams.get('q') ?? '').trim().slice(0, 100).replace(/[%_\\,()"*]/g, ' ')

    const db = supabaseAdmin()
    let q = db
      .from('platform_audit_log')
      .select('id, actor_id, actor_email, action, category, target_account, summary, details, ip, created_at')
      .order('id', { ascending: false })
      .limit(csv ? 5000 : 100)
    if (category && CATEGORIES.includes(category)) q = q.eq('category', category)
    if (account && UUID_RE.test(account)) q = q.eq('target_account', account)
    if (Number.isInteger(before) && before > 0) q = q.lt('id', before)
    if (search) q = q.or(`summary.ilike.%${search}%,actor_email.ilike.%${search}%,action.ilike.%${search}%`)
    const { data, error } = await q
    if (error) throw error

    const accountIds = [...new Set((data ?? []).map((r) => r.target_account).filter(Boolean))] as string[]
    const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))] as string[]
    const [accs, people] = await Promise.all([
      accountIds.length ? db.from('accounts').select('id, name').in('id', accountIds) : Promise.resolve({ data: [] }),
      actorIds.length ? db.from('profiles').select('user_id, full_name').in('user_id', actorIds) : Promise.resolve({ data: [] }),
    ])
    const accName = new Map((accs.data ?? []).map((a) => [a.id as string, a.name as string]))
    const actorName = new Map((people.data ?? []).map((p) => [p.user_id as string, p.full_name as string]))
    const rows = (data ?? []).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      actor: r.actor_id ? actorName.get(r.actor_id) || r.actor_email || 'Unknown' : 'System',
      actor_email: r.actor_email,
      action: r.action,
      category: r.category,
      account: r.target_account ? accName.get(r.target_account) ?? 'Deleted workspace' : null,
      account_id: r.target_account,
      summary: r.summary,
      details: r.details,
      ip: maskIp(r.ip),
    }))

    if (csv) {
      const head = ['When (UTC)', 'Who', 'Email', 'Action', 'Type', 'Client', 'Summary', 'IP']
      const lines = [head.map(csvCell).join(',')].concat(
        rows.map((r) =>
          [r.created_at, r.actor, r.actor_email, r.action, r.category, r.account, r.summary, r.ip].map(csvCell).join(','),
        ),
      )
      return new NextResponse(lines.join('\r\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="guardify-audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
          'Cache-Control': 'no-store',
        },
      })
    }
    return NextResponse.json({ entries: rows, nextBefore: rows.length === 100 ? rows[rows.length - 1].id : null })
  } catch (err) {
    return platformErrorResponse(err)
  }
}
