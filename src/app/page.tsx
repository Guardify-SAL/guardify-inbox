import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient as createAnonClient } from "@supabase/supabase-js";

import { LandingPage, type LandingSettings } from "@/components/landing/landing-page";
import type { PlanRow } from "@/lib/saas/access";
import { PRODUCT_NAME, SAAS_MODE } from "@/lib/saas/mode";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = SAAS_MODE
  ? {
      title: `${PRODUCT_NAME} · One WhatsApp inbox for your whole team`,
      description:
        "One shared WhatsApp inbox for your team, with a sales pipeline, broadcasts, chatbot menus and automations. Start a free trial. By Guardify SAL.",
      robots: { index: true, follow: true },
    }
  : {};

const DEFAULT_SETTINGS: LandingSettings = {
  trial_days: 14,
  ai_addon_price: 0,
  ai_addon_note: "Connect your own AI provider key. AI usage is billed to you directly by your AI provider.",
  support_email: null,
  support_whatsapp: null,
};

async function loadPublicData(): Promise<{ plans: PlanRow[]; settings: LandingSettings }> {
  try {
    const db = createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const [plans, settings] = await Promise.all([
      db.from("plans").select("*").eq("is_public", true).order("sort_order"),
      db
        .from("platform_settings")
        .select("trial_days, ai_addon_price, ai_addon_note, support_email, support_whatsapp, extra_seat_price, signups_enabled")
        .eq("id", 1)
        .maybeSingle(),
    ]);
    return {
      plans: (plans.data as PlanRow[] | null) ?? [],
      settings: { ...DEFAULT_SETTINGS, ...((settings.data as Partial<LandingSettings> | null) ?? {}) },
    };
  } catch (err) {
    console.error("[landing] could not load plans:", err);
    return { plans: [], settings: DEFAULT_SETTINGS };
  }
}

export default async function RootPage() {
  // Guardify's own inbox has no landing page.
  if (!SAAS_MODE) redirect("/dashboard");

  const supabase = await createClient();
  const [{ plans, settings }, { data }] = await Promise.all([loadPublicData(), supabase.auth.getUser()]);
  return <LandingPage plans={plans} settings={settings} signedIn={!!data.user} />;
}
