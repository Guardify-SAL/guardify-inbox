"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  Bot,
  CornerDownLeft,
  FileText,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  Radio,
  Search,
  Settings,
  Users,
  Workflow,
  Zap,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/dashboard", key: "overview", icon: LayoutDashboard },
  { href: "/inbox", key: "inbox", icon: MessageSquare },
  { href: "/contacts", key: "contacts", icon: Users },
  { href: "/pipelines", key: "pipelines", icon: GitBranch },
  { href: "/broadcasts", key: "broadcasts", icon: Radio },
  { href: "/settings?tab=templates", key: "templates", icon: FileText },
  { href: "/flows", key: "flows", icon: Workflow },
  { href: "/automations", key: "automations", icon: Zap },
  { href: "/agents", key: "aiAgents", icon: Bot },
  { href: "/settings", key: "settings", icon: Settings },
] as const;

interface ContactHit {
  id: string;
  name: string | null;
  phone: string;
  company: string | null;
}

type Item =
  | { kind: "page"; href: string; label: string; icon: (typeof PAGES)[number]["icon"] }
  | { kind: "contact"; contact: ContactHit };

/** ⌘K / Ctrl+K: jump to any page or find a contact and open their chat. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("CommandPalette");
  const tNav = useTranslations("Sidebar");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<ContactHit[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery("");
      setContacts([]);
      setActive(0);
    }
    onOpenChange(next);
  };

  // Contact search, debounced. RLS keeps it inside the user's account.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const handle = window.setTimeout(async () => {
      const safe = q.replace(/[%,()]/g, " ");
      const { data } = await createClient()
        .from("contacts")
        .select("id, name, phone, company")
        .or(`name.ilike.%${safe}%,phone.ilike.%${safe}%,company.ilike.%${safe}%`)
        .limit(6);
      setContacts((data as ContactHit[] | null) ?? []);
    }, 180);
    return () => window.clearTimeout(handle);
  }, [query]);

  const items: Item[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = PAGES.map((p) => ({
      kind: "page" as const,
      href: p.href,
      label: tNav(p.key),
      icon: p.icon,
    })).filter((p) => !q || p.label.toLowerCase().includes(q));
    const hits = q.length >= 2 ? contacts : [];
    return [...pages, ...hits.map((c) => ({ kind: "contact" as const, contact: c }))];
  }, [query, contacts, tNav]);

  const activeIndex = Math.min(active, Math.max(items.length - 1, 0));

  async function choose(item: Item | undefined) {
    if (!item) return;
    handleOpenChange(false);
    if (item.kind === "page") {
      router.push(item.href);
      return;
    }
    const { data } = await createClient()
      .from("conversations")
      .select("id")
      .eq("contact_id", item.contact.id)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1);
    const convId = (data as { id: string }[] | null)?.[0]?.id;
    router.push(convId ? `/inbox?c=${convId}` : "/contacts");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(Math.min(activeIndex + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(activeIndex - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void choose(items[activeIndex]);
    }
  }

  const pageItems = items.filter((i) => i.kind === "page");
  const contactItems = items.filter((i) => i.kind === "contact");

  const row = (item: Item, index: number) => {
    const selected = index === activeIndex;
    const base = cn(
      "flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm transition-colors",
      selected ? "bg-primary-soft text-primary-text" : "text-foreground hover:bg-muted",
    );
    if (item.kind === "page") {
      const Icon = item.icon;
      return (
        <button key={item.href} type="button" className={base} onMouseEnter={() => setActive(index)} onClick={() => void choose(item)}>
          <Icon className={cn("size-4", selected ? "text-primary" : "text-muted-foreground")} />
          <span className="flex-1 font-medium">{item.label}</span>
          {selected ? <CornerDownLeft className="size-3.5 opacity-60" /> : null}
        </button>
      );
    }
    const c = item.contact;
    const initials = (c.name ?? c.phone).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    return (
      <button key={c.id} type="button" className={base} onMouseEnter={() => setActive(index)} onClick={() => void choose(item)}>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary-text">
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{c.name ?? c.phone}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[c.phone, c.company].filter(Boolean).join(" · ")}
          </span>
        </span>
        {selected ? <span className="text-xs opacity-70">{t("openChat")}</span> : null}
      </button>
    );
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/20 backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup
          initialFocus={inputRef}
          className="fixed top-[12vh] left-1/2 z-50 w-[min(620px,calc(100%-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-lift ring-1 ring-border outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-open:slide-in-from-top-2 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          <DialogPrimitive.Title className="sr-only">{t("title")}</DialogPrimitive.Title>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={t("placeholder")}
              className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">Esc</kbd>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {pageItems.length > 0 ? (
              <p className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t("pages")}</p>
            ) : null}
            {pageItems.map((it) => row(it, items.indexOf(it)))}
            {contactItems.length > 0 ? (
              <p className="px-3 pt-3 pb-1 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t("contacts")}</p>
            ) : null}
            {contactItems.map((it) => row(it, items.indexOf(it)))}
            {items.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
            ) : null}
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
