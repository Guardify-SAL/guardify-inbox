import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { SAAS_MODE } from "@/lib/saas/mode";

// Shared metadata for auth pages (login / signup / forgot-password).
// None of these should be indexed — they'd compete with the marketing
// landing in SERPs and offer nothing to a searcher who hasn't already
// signed up. Each page still gets its own <title> via its own
// metadata.title override below the route group layout.
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

// Redesign v1: brand panel on the left (lg+), the auth form on the right.
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("AuthLayout");
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="relative hidden w-[44%] max-w-[640px] shrink-0 flex-col justify-between overflow-hidden bg-[#1a1230] p-14 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full bg-[#7c4deb]/30 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-48 -left-32 size-[460px] rounded-full bg-[#2a9fa4]/20 blur-3xl"
        />
        <div className="gi-fade-in relative flex items-center gap-3">
          <Image src="/brand/guardify-logo.png" alt="Guardify" width={44} height={44} className="h-11 w-11" priority />
          <span className="text-xl font-bold">Guardify Inbox</span>
        </div>
        <div className="gi-page relative max-w-[500px] space-y-4">
          <h2 className="text-4xl leading-tight font-bold">
            {SAAS_MODE ? "Your WhatsApp sales and support, in one team inbox." : t("headline")}
          </h2>
          <p className="text-base leading-relaxed text-[#c9c2e6]">
            {SAAS_MODE
              ? "Shared inbox, sales pipeline, broadcasts, chatbot menus and automations for your whole team."
              : t("subline")}
          </p>
        </div>
        {SAAS_MODE ? (
          <div className="relative flex flex-wrap items-center gap-2.5 text-xs text-[#c9c2e6]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1ebff] px-2.5 py-1 font-semibold text-[#6a3bd9]">
              <span className="size-1.5 rounded-full bg-[#7c4deb]" />
              Free trial, no card needed
            </span>
            <span>A product of Guardify SAL, Beirut</span>
          </div>
        ) : (
        <div className="relative flex gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f5f5] px-2.5 py-1 text-xs font-semibold text-[#1f7f83]">
            <span className="size-1.5 rounded-full bg-[#2a9fa4]" />
            Tapmetic
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1ebff] px-2.5 py-1 text-xs font-semibold text-[#6a3bd9]">
            <span className="size-1.5 rounded-full bg-[#7c4deb]" />
            Guardify
          </span>
        </div>
        )}
      </aside>
      <div className="gi-route min-w-0 flex-1">{children}</div>
    </div>
  );
}
