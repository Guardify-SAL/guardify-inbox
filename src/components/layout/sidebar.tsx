"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useTotalUnread } from "@/hooks/use-total-unread";
import {
  Bot,
  Crown,
  FileText,
  GitBranch,
  LifeBuoy,
  LayoutDashboard,
  MessageCircle,
  MessageSquare,
  Radio,
  Settings,
  Shield,
  User,
  UserCog,
  Users,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useWhatsAppHealth } from "@/hooks/use-whatsapp-health";
import type { AccountRole } from "@/lib/auth/roles";
import { SAAS_MODE } from "@/lib/saas/mode";

// Per-role chip metadata used in the sidebar's account strip + the
// Members tab roster. Keeping this near both consumers in a single
// place avoids drift between the two surfaces — when a designer
// wants to recolour "agent" rows, this is the one diff.
export const ROLE_CHIP: Record<
  AccountRole,
  { icon: typeof Crown; labelKey: string; className: string }
> = {
  owner: {
    icon: Crown,
    labelKey: "roleOwner",
    // Amber: scarce, immutable, "the boss" — gets visual emphasis.
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  admin: {
    icon: Shield,
    labelKey: "roleAdmin",
    // Primary-tinted: significant but not as scarce as owner.
    className:
      "border-primary/40 bg-primary-soft text-primary-text",
  },
  agent: {
    icon: UserCog,
    labelKey: "roleAgent",
    // Neutral slate: the operational default.
    className:
      "border-border bg-muted text-foreground",
  },
  viewer: {
    icon: User,
    labelKey: "roleViewer",
    // Muted slate: read-only role; visually quieter than agent.
    className:
      "border-border bg-card text-muted-foreground",
  },
};
interface NavItem {
  href: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  /**
   * When true, the nav row renders a small "Beta" chip after the label.
   * Purely informational — doesn't affect routing or access.
   */
  beta?: boolean;
}

// Redesign v1: navigation grouped by job. Notifications moved to the
// bell in the header; Templates gets its own entry (opens the
// Templates tab in Settings).
const navGroups: { labelKey: string | null; items: NavItem[] }[] = [
  {
    labelKey: null,
    items: [{ href: "/dashboard", labelKey: "overview", icon: LayoutDashboard }],
  },
  {
    labelKey: "groupConversations",
    items: [
      { href: "/inbox", labelKey: "inbox", icon: MessageSquare },
      { href: "/contacts", labelKey: "contacts", icon: Users },
      { href: "/pipelines", labelKey: "pipelines", icon: GitBranch },
    ],
  },
  {
    labelKey: "groupGrow",
    items: [
      { href: "/broadcasts", labelKey: "broadcasts", icon: Radio },
      { href: "/settings?tab=templates", labelKey: "templates", icon: FileText },
    ],
  },
  {
    labelKey: "groupAutomate",
    items: [
      { href: "/flows", labelKey: "flows", icon: Workflow, beta: true },
      { href: "/automations", labelKey: "automations", icon: Zap },
      { href: "/agents", labelKey: "aiAgents", icon: Bot },
    ],
  },
];

interface SidebarProps {
  /** Controlled on mobile by the Header's hamburger button. Ignored on lg+. */
  open?: boolean;
  onClose?: () => void;
}

import { useTranslations } from "next-intl";

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const totalUnread = useTotalUnread();
  const health = useWhatsAppHealth();
  const settingsTab = searchParams.get("tab");

  const isActive = (href: string) => {
    if (href.startsWith("/settings?tab=")) {
      return pathname === "/settings" && settingsTab === href.split("=")[1];
    }
    if (href === "/settings") {
      return pathname === "/settings" && settingsTab !== "templates";
    }
    return pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
  };

  // Close the drawer when route changes — users opened it to navigate,
  // so once they pick a destination the drawer should get out of the way.
  useEffect(() => {
    onClose?.();
    // Only pathname drives this — onClose identity doesn't need to re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Lock body scroll and allow Escape to close while the drawer is open on
  // mobile. No-ops on desktop because the sidebar isn't positioned there.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop — only exists on mobile and only when open. Clicking
          it closes the drawer. Hidden from lg+ since the sidebar is
          part of the main flex row there. */}
      <button
        type="button"
        aria-label={t("closeMenu")}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          // Mobile: fixed drawer that slides in from the left.
          "fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar",
          "transition-transform duration-200 ease-out will-change-transform",
          open ? "translate-x-0" : "-translate-x-full",
          // Desktop: static, always visible — reset all the mobile framing.
          "lg:static lg:z-0 lg:w-62 lg:translate-x-0 lg:transition-none",
        )}
        aria-label={t("primaryNav")}
      >
        {/* Logo row. On mobile we put a close button here. */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
          <Link href="/dashboard" className="gi-press flex items-center gap-2.5">
            <Image
              src="/brand/guardify-logo.png"
              alt="Guardify"
              width={34}
              height={34}
              className="h-8 w-8"
              priority
            />
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-bold text-foreground">Guardify</span>
              <span className="text-[11px] font-medium text-muted-foreground">Inbox</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {navGroups.map((group, gi) => (
            <div key={group.labelKey ?? gi} className={cn(gi > 0 && "mt-4")}>
              {group.labelKey ? (
                <p className="px-2.5 pb-1.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-foreground/80 uppercase">
                  {t(group.labelKey)}
                </p>
              ) : null}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group/nav relative flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-sm font-medium transition-[background-color,color] duration-150 lg:py-2",
                          active
                            ? "bg-primary-soft font-semibold text-primary-text"
                            : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <span
                            aria-hidden
                            className="gi-pop absolute top-1/2 -left-3 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary"
                          />
                        ) : null}
                        <item.icon
                          className={cn(
                            "h-[18px] w-[18px] transition-transform duration-150 group-hover/nav:scale-110",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        />
                        <span className="flex-1">{t(item.labelKey)}</span>
                        {item.beta && (
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                            {t("beta")}
                          </span>
                        )}
                        {item.href === "/inbox" && totalUnread > 0 && (
                          <span
                            aria-label={t("unreadConversations", { count: totalUnread })}
                            key={totalUnread}
                            className="gi-pop flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground"
                          >
                            {totalUnread > 99 ? "99+" : totalUnread}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 px-3 pb-2">
          {SAAS_MODE ? (
            <Link
              href="/support"
              aria-current={pathname.startsWith("/support") ? "page" : undefined}
              className={cn(
                "mb-0.5 flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-sm font-medium transition-colors lg:py-2",
                pathname.startsWith("/support")
                  ? "bg-primary-soft font-semibold text-primary-text"
                  : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <LifeBuoy className={cn("h-[18px] w-[18px]", pathname.startsWith("/support") ? "text-primary" : "text-muted-foreground")} />
              Help & support
            </Link>
          ) : null}
          <Link
            href="/settings"
            aria-current={isActive("/settings") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-sm font-medium transition-colors lg:py-2",
              isActive("/settings")
                ? "bg-primary-soft font-semibold text-primary-text"
                : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Settings className={cn("h-[18px] w-[18px]", isActive("/settings") ? "text-primary" : "text-muted-foreground")} />
            {t("settings")}
          </Link>
        </div>

        {/* The WhatsApp line this workspace sends from, always visible. */}
        <Link
          href="/settings?tab=whatsapp"
          className="flex shrink-0 items-center gap-2.5 border-t border-border p-3 transition-colors hover:bg-muted/60"
        >
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-[10px]",
              health?.state === "connected" ? "bg-status-good/12 text-status-good" : "bg-muted text-muted-foreground",
            )}
          >
            <MessageCircle className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">
              {health?.displayPhoneNumber ?? t("whatsappLine")}
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  !health
                    ? "bg-muted-foreground/50"
                    : health.state !== "connected"
                      ? "bg-status-critical"
                      : health.quality === "RED"
                        ? "bg-status-critical"
                        : health.quality === "YELLOW"
                          ? "bg-status-warning"
                          : "bg-status-good",
                )}
              />
              <span className="truncate">
                {!health
                  ? t("whatsappChecking")
                  : health.state === "connected"
                    ? t("whatsappConnected", { quality: t(`quality.${health.quality}`) })
                    : health.state === "disconnected"
                      ? t("whatsappDisconnected")
                      : t("whatsappUnavailable")}
              </span>
            </span>
          </span>
        </Link>
      </aside>
    </>
  );
}
