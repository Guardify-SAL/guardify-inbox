import type { Conversation, ConversationStatus } from "@/types";

export const INBOX_FILTERS = [
  "all",
  "unread",
  "waiting",
  "unassigned",
  "expiring",
  "open",
  "pending",
  "closed",
  "snoozed",
  "hidden",
] as const;

export type InboxFilter = (typeof INBOX_FILTERS)[number];

const WINDOW_MS = 24 * 60 * 60 * 1000;
const EXPIRING_WITHIN_MS = 2 * 60 * 60 * 1000;

export function parseInboxFilter(raw: string | null | undefined): InboxFilter {
  return (INBOX_FILTERS as readonly string[]).includes(raw ?? "")
    ? (raw as InboxFilter)
    : "all";
}

export function isAwaitingReply(c: Conversation): boolean {
  if (c.status === "closed" || !c.last_inbound_at) return false;
  if (!c.last_reply_at) return true;
  return new Date(c.last_reply_at).getTime() < new Date(c.last_inbound_at).getTime();
}

export function isWindowClosing(c: Conversation, now: number): boolean {
  if (!isAwaitingReply(c) || !c.last_inbound_at) return false;
  const closesAt = new Date(c.last_inbound_at).getTime() + WINDOW_MS;
  return closesAt > now && closesAt - now <= EXPIRING_WITHIN_MS;
}

/** Snoozed until a future time (migration 070). A new customer message clears it. */
export function isSnoozed(c: Conversation, now: number): boolean {
  return !!c.snoozed_until && new Date(c.snoozed_until).getTime() > now;
}

/** Minutes the customer has been waiting for a reply, or null. */
export function waitingMinutes(c: Conversation, now: number): number | null {
  if (!isAwaitingReply(c) || !c.last_inbound_at) return null;
  return Math.max(0, Math.floor((now - new Date(c.last_inbound_at).getTime()) / 60000));
}

function byOldestInbound(a: Conversation, b: Conversation): number {
  return (a.last_inbound_at ?? "").localeCompare(b.last_inbound_at ?? "");
}

export function applyInboxFilter(
  conversations: Conversation[],
  filter: InboxFilter,
  now: number,
): Conversation[] {
  // Hidden chats only show under "Hidden" until an admin brings them back.
  if (filter === "hidden") return conversations.filter((c) => !!c.hidden_at);
  if (conversations.some((c) => !!c.hidden_at)) {
    conversations = conversations.filter((c) => !c.hidden_at);
  }
  // Snoozed chats only show under "Snoozed" until they wake up.
  if (filter === "snoozed") return conversations.filter((c) => isSnoozed(c, now));
  if (conversations.some((c) => isSnoozed(c, now))) {
    conversations = conversations.filter((c) => !isSnoozed(c, now));
  }
  switch (filter) {
    case "all":
      return conversations;
    case "unread":
      return conversations.filter((c) => c.unread_count > 0);
    case "waiting":
      return conversations.filter(isAwaitingReply).sort(byOldestInbound);
    case "expiring":
      return conversations.filter((c) => isWindowClosing(c, now)).sort(byOldestInbound);
    case "unassigned":
      return conversations.filter((c) => c.status === "open" && !c.assigned_agent_id);
    default:
      return conversations.filter((c) => c.status === (filter as ConversationStatus));
  }
}
