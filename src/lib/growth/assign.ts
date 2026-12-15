import type { Brand } from '@/lib/brand'

export interface AssignCandidate {
  userId: string
  role: string
  online: boolean
  openAssigned: number
}

/**
 * Who should get a new, unassigned chat:
 *  1. the person set for the contact's brand (Tapmetic / Guardify), if they're a member;
 *  2. otherwise round-robin: online agents first, then whoever has the
 *     fewest open chats, ties broken by user id so it's deterministic.
 * Viewers never receive chats.
 */
export function pickAssignee(
  candidates: AssignCandidate[],
  opts: { brand: Brand | null; tapmeticTo: string | null; guardifyTo: string | null },
): string | null {
  const eligible = candidates.filter((c) => c.role !== 'viewer')
  if (eligible.length === 0) return null
  const brandTarget =
    opts.brand === 'tapmetic' ? opts.tapmeticTo : opts.brand === 'guardify' ? opts.guardifyTo : null
  if (brandTarget && eligible.some((c) => c.userId === brandTarget)) return brandTarget
  const sorted = [...eligible].sort(
    (a, b) =>
      Number(b.online) - Number(a.online) || a.openAssigned - b.openAssigned || a.userId.localeCompare(b.userId),
  )
  return sorted[0].userId
}
