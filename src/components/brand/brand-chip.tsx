import type { Brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

const LABEL: Record<Brand, string> = { tapmetic: "Tapmetic", guardify: "Guardify" };

/** Small coloured pill naming the brand: teal for Tapmetic, violet for Guardify. */
export function BrandChip({ brand, className }: { brand: Brand; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        brand === "tapmetic" ? "bg-brand-tapmetic-soft text-brand-tapmetic-fg" : "bg-primary-soft text-primary-text",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", brand === "tapmetic" ? "bg-brand-tapmetic" : "bg-primary")} />
      {LABEL[brand]}
    </span>
  );
}

/** Avatar tint for a contact's brand. */
export function brandAvatarClass(brand: Brand | null) {
  return brand === "tapmetic"
    ? "bg-brand-tapmetic-soft text-brand-tapmetic-fg"
    : brand === "guardify"
      ? "bg-primary-soft text-primary-text"
      : "bg-muted text-foreground";
}
