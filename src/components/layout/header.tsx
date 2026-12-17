"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useState } from "react";
import { Bell, LogOut, Menu, Search, Settings as SettingsIcon, User } from "lucide-react";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { CommandPalette } from "@/components/layout/command-palette";
import { ROLE_CHIP } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ModeToggle } from "@/components/layout/mode-toggle";

const pageTitles: Record<string, string> = {
  "/dashboard": "dashboard",
  "/inbox": "inbox",
  "/notifications": "notifications",
  "/contacts": "contacts",
  "/pipelines": "pipelines",
  "/broadcasts": "broadcasts",
  "/automations": "automations",
  "/flows": "flows",
  "/agents": "aiAgents",
  "/settings": "settings",
};

function getPageTitleKey(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const match = Object.entries(pageTitles).find(([path]) =>
    pathname.startsWith(path),
  );
  return match ? match[1] : "dashboard";
}

interface HeaderProps {
  /** Wired to the shell's drawer state. Used only on mobile — the
   *  hamburger button is hidden on lg+. */
  onOpenSidebar?: () => void;
}

import { useTranslations } from "next-intl";
import { SAAS_MODE } from '@/lib/saas/mode';

// Neutral wording on the client service (the defaults name Guardify's brands).
const SAAS_SUBTITLES: Record<string, string> = {
  dashboard: 'How your business is doing on WhatsApp',
  contacts: 'Everyone who has messaged your business',
};

export function Header({ onOpenSidebar }: HeaderProps) {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const tSide = useTranslations("Sidebar");
  const { profile, signOut, accountRole } = useAuth();
  const titleKey = getPageTitleKey(pathname);
  const unreadNotifications = useUnreadNotifications();
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Header only renders client-side (after auth resolves), so navigator is safe here.
  const [isMac] = useState(
    () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform),
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const initial =
    profile?.full_name?.charAt(0)?.toUpperCase() ??
    profile?.email?.charAt(0)?.toUpperCase() ??
    "U";

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:px-7">
      <div className="flex min-w-0 items-center gap-2">
        {/* Hamburger — mobile only. 44×44 hit target per Apple HIG. */}
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label={t("openMenu")}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div key={pathname.startsWith("/support") ? "support" : titleKey} className="gi-fade-in min-w-0">
          <h1 className="truncate text-lg font-bold text-foreground sm:text-xl">
            {pathname.startsWith("/support") ? "Help & support" : t(titleKey as string)}
          </h1>
          <p className="hidden truncate text-[12.5px] text-muted-foreground sm:block">
            {pathname.startsWith("/support")
              ? "Talk to the Guardify team"
              : SAAS_MODE && SAAS_SUBTITLES[titleKey] ? SAAS_SUBTITLES[titleKey] : t(`sub.${titleKey}` as string)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label={t("search")}
          className="flex h-10 w-10 items-center justify-center gap-2 rounded-[10px] text-muted-foreground transition-colors hover:text-foreground md:w-72 md:justify-start md:bg-muted md:px-3 md:hover:bg-accent"
        >
          <Search className="size-4 shrink-0" />
          <span className="hidden flex-1 truncate text-left text-[13px] md:block">{t("searchPlaceholder")}</span>
          <kbd className="hidden rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold md:block">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>

        <Link
          href="/notifications"
          aria-label={tSide("notifications")}
          className={cn(
            "relative flex h-10 w-10 items-center justify-center rounded-[10px] border border-border text-foreground/80 transition-colors hover:bg-muted hover:text-foreground",
            pathname.startsWith("/notifications") && "border-primary/40 bg-primary-soft text-primary-text",
          )}
        >
          <Bell className="size-[18px]" />
          {unreadNotifications > 0 ? (
            <span
              key={unreadNotifications}
              aria-label={tSide("unreadNotifications", { count: unreadNotifications })}
              className="gi-pop absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-status-critical px-1 text-[10px] font-bold text-white ring-2 ring-card"
            >
              {unreadNotifications > 9 ? "9+" : unreadNotifications}
            </span>
          ) : null}
        </Link>

        <ModeToggle className="rounded-[10px]" />

        <DropdownMenu>
        <DropdownMenuTrigger
          className="flex items-center gap-2.5 rounded-[10px] px-1 py-1 transition-colors hover:bg-muted/70 focus:bg-muted/70 focus:outline-none data-popup-open:bg-muted/70 sm:pr-3"
          aria-label={t("openAccountMenu")}
        >
          <Avatar className="size-9">
            {profile?.avatar_url ? (
              <AvatarImage
                src={profile.avatar_url}
                alt={profile.full_name ?? t("defaultAvatar")}
              />
            ) : null}
            <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary-text">
              {initial}
            </AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 flex-col items-start leading-tight sm:flex">
            <span className="max-w-36 truncate text-[13px] font-semibold text-foreground">
              {profile?.full_name ?? t("defaultUser")}
            </span>
            {accountRole ? (
              <span className="text-[11px] text-muted-foreground">
                {tSide(ROLE_CHIP[accountRole].labelKey)}
              </span>
            ) : null}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className="min-w-56 bg-popover text-popover-foreground ring-border"
        >
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium text-foreground">
              {profile?.full_name ?? t("defaultUser")}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {profile?.email ?? ""}
            </p>
          </div>
          <DropdownMenuSeparator className="bg-border" />
          <DropdownMenuItem
            render={
              <Link
                href="/settings?tab=profile"
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              />
            }
          >
            <User className="size-4" />
            {t("menuProfile")}
          </DropdownMenuItem>
          <DropdownMenuItem
            render={
              <Link
                href="/settings?tab=whatsapp"
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              />
            }
          >
            <SettingsIcon className="size-4" />
            {t("menuSettings")}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-border" />
          <DropdownMenuItem
            onClick={signOut}
            className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
          >
            <LogOut className="size-4" />
            {t("menuSignOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
