import type { Tag } from "@/types";

export type Brand = "tapmetic" | "guardify";

/**
 * Which of Guardify SAL's brands a contact belongs to, read from the
 * "Tapmetic" / "Guardify" tags the welcome flow and automations set.
 * A contact tagged with both counts as Tapmetic only if Guardify is
 * absent, so mixed contacts show as Guardify (the company account).
 */
export function brandOf(tags: Pick<Tag, "name">[] | undefined | null): Brand | null {
  if (!tags?.length) return null;
  const names = tags.map((t) => t.name.trim().toLowerCase());
  if (names.includes("guardify")) return "guardify";
  if (names.includes("tapmetic")) return "tapmetic";
  return null;
}
