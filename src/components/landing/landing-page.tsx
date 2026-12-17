import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  Globe2,
  KanbanSquare,
  LifeBuoy,
  Lock,
  Megaphone,
  MessageSquare,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Workflow,
} from "lucide-react";

import { formatPrice, type PlanRow } from "@/lib/saas/access";
import { COMPANY_NAME, PRODUCT_NAME } from "@/lib/saas/mode";

export interface LandingSettings {
  trial_days: number;
  ai_addon_price: number | string;
  ai_addon_note: string;
  support_email: string | null;
  support_whatsapp: string | null;
  extra_seat_price?: number | string;
  signups_enabled?: boolean;
}

// Every line here describes something the product does today. Planned
// modules are listed separately under "Coming next".
const FEATURES = [
  { icon: MessageSquare, title: "Team inbox", text: "Your whole team answers from one WhatsApp number. Assign chats, add internal notes and never reply twice." },
  { icon: Users, title: "Contacts", text: "Every customer with their conversations, tags, notes and custom fields on one page. Import from a spreadsheet." },
  { icon: KanbanSquare, title: "Sales pipelines", text: "Turn conversations into deals and move them from first message to paid, with values and owners." },
  { icon: Megaphone, title: "Broadcasts", text: "Send approved templates to the right list and see delivered, read and replied, with the cost before you send." },
  { icon: Workflow, title: "Chatbot menus & automations", text: "Welcome menus, keyword replies, follow-ups and tagging that run on their own, day and night." },
  { icon: BarChart3, title: "Know what messages cost", text: "See what Meta charges per conversation and per campaign, so the WhatsApp bill is never a surprise." },
  { icon: Sparkles, title: "Ratings, assignment & alerts", text: "Ask customers to rate the service, share new chats fairly across the team and get phone notifications." },
  { icon: Bot, title: "AI replies (add-on)", text: "Connect your own AI key to draft or send answers from your own documents and FAQs." },
];

const COMING = ["Invoices & quotes with pay links", "Inventory & purchasing", "Bookings & projects", "Finance & employees", "Instagram, Messenger & email in the inbox"];

const STEPS = [
  { title: "Create your workspace", text: "Sign up with your email. Your free trial of the Business plan starts right away." },
  { title: "Connect your number", text: "Link your WhatsApp Business number on the official WhatsApp Business Platform. We guide you step by step." },
  { title: "Invite your team", text: "Add your people, give each one a role, and start answering customers together." },
];

function faq(trialDays: number) {
  return [
    {
      q: "Do I need a new WhatsApp number?",
      a: "You can use your current number. It moves to the official WhatsApp Business Platform, so it stops working in the WhatsApp Business phone app at the same time. Many businesses use a second number to start.",
    },
    {
      q: "How does the free trial work?",
      a: `You get ${trialDays} days with the Business plan. No card is needed. When the trial ends, nothing is deleted: you can still read your conversations, and sending is paused until you choose a plan.`,
    },
    {
      q: "How do I pay?",
      a: "By Whish, OMT, bank transfer or cash. Request a plan from Settings › Plan & billing, pay, and we activate it within one working day. You can pay several months at once.",
    },
    {
      q: "Are WhatsApp message fees included?",
      a: "No. Meta charges WhatsApp conversation fees to your WhatsApp Business account directly. Guardify Inbox shows you those costs so you can keep track of them.",
    },
    {
      q: "Can I connect my own systems?",
      a: "Yes, on the Enterprise plan: you get API access and webhooks today. Ready-made ERP and CRM connections are coming to Enterprise next.",
    },
    {
      q: "Is my data separate from other businesses?",
      a: "Yes. Every workspace is isolated in the database, and only the people you invite can see your conversations. Our privacy policy explains how we handle data.",
    },
  ];
}

function PlanCard({ plan, popular, seatPrice, cta, ctaHref }: { plan: PlanRow; popular: boolean; seatPrice: string | null; cta: string; ctaHref: string }) {
  const price = formatPrice(plan.price_monthly, plan.currency);
  const dark = popular;
  return (
    <div
      className={
        "relative flex flex-col gap-4 rounded-2xl border p-7 " +
        (dark
          ? "border-2 border-[#7c4deb] bg-[#1b1330] text-white shadow-[0_24px_60px_-24px_rgba(124,77,235,0.55)]"
          : "border-[#e8e6f0] bg-white text-[#17142a]")
      }
    >
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-xl font-bold">{plan.name}</h3>
        {popular ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#d8ccfb]">
            <span className="size-1.5 rounded-full bg-[#a98bf2]" /> Most popular
          </span>
        ) : null}
      </div>
      {plan.tagline ? <p className={"text-sm " + (dark ? "text-[#c6bddf]" : "text-[#6b6880]")}>{plan.tagline}</p> : null}
      <div className="flex items-baseline gap-1.5">
        <span className="text-[44px] leading-none font-extrabold tracking-tight">{price ?? "Custom"}</span>
        {price ? <span className={"text-[15px] font-medium " + (dark ? "text-[#c6bddf]" : "text-[#6b6880]")}>/ month</span> : null}
      </div>
      <Link
        href={ctaHref}
        className={
          "inline-flex h-12 items-center justify-center rounded-xl text-[15px] font-semibold transition-colors focus-visible:ring-4 focus-visible:ring-[#7c4deb]/40 focus-visible:outline-none " +
          (dark ? "bg-[#7c4deb] text-white hover:bg-[#6a3bd9]" : "border border-[#e8e6f0] bg-white text-[#17142a] hover:bg-[#f7f6fb]")
        }
      >
        {price ? cta : "Talk to us"}
      </Link>
      <div className={"h-px " + (dark ? "bg-white/12" : "bg-[#e8e6f0]")} />
      <ul className="flex flex-col gap-3">
        <li className="flex items-start gap-2.5 text-[14.5px] font-medium">
          <Check className={"mt-0.5 size-[17px] shrink-0 " + (dark ? "text-[#a98bf2]" : "text-[#16a34a]")} strokeWidth={2.4} />
          <span className={dark ? "text-[#ebe6f7]" : "text-[#3d3a52]"}>
            {plan.max_members == null ? "Unlimited team members" : `${plan.max_members} team members`}
            {plan.max_members != null && seatPrice ? ` · more for ${seatPrice} each` : ""}
          </span>
        </li>
        {plan.features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-[14.5px] font-medium">
            <Check className={"mt-0.5 size-[17px] shrink-0 " + (dark ? "text-[#a98bf2]" : "text-[#16a34a]")} strokeWidth={2.4} />
            <span className={dark ? "text-[#ebe6f7]" : "text-[#3d3a52]"}>{f}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Illustration of the inbox, drawn in HTML (sample names, not customers). */
function ProductShot() {
  const chats = [
    { n: "Rami H.", m: "I'm interested in an NFC card", t: "2m", u: 2, active: true },
    { n: "Lea K.", m: "Thanks! When will it ship?", t: "14m" },
    { n: "Karim N.", m: "Can you quote 25 cards with our logo?", t: "1h" },
    { n: "Maya S.", m: "Perfect, paid via Whish ✓", t: "3h" },
  ];
  return (
    <div aria-hidden className="mx-auto w-full max-w-[1100px] overflow-hidden rounded-t-[20px] border border-b-0 border-white/15 bg-white/[0.06] p-2.5 pb-0">
      <div className="grid h-[420px] grid-cols-1 overflow-hidden rounded-t-xl bg-[#f7f7fb] text-[#17142a] sm:grid-cols-[200px_280px_1fr]">
        <div className="hidden flex-col gap-1 border-r border-[#e8e6f0] bg-white p-3 sm:flex">
          <div className="mb-3 flex items-center gap-2 px-1">
            <Image src="/brand/guardify-logo.png" alt="" width={26} height={26} />
            <span className="text-sm font-bold">Guardify</span>
          </div>
          {[
            ["Overview", false],
            ["Inbox", true],
            ["Contacts", false],
            ["Pipelines", false],
            ["Broadcasts", false],
            ["Automations", false],
          ].map(([l, a]) => (
            <div key={l as string} className={"rounded-lg px-2.5 py-2 text-[12.5px] font-medium " + (a ? "bg-[#f1ebff] font-semibold text-[#6a3bd9]" : "text-[#3d3a52]")}>
              {l}
            </div>
          ))}
        </div>
        <div className="flex flex-col border-r border-[#e8e6f0] bg-white">
          <div className="border-b border-[#e8e6f0] p-3">
            <div className="flex items-center gap-2 rounded-lg bg-[#f2f1f7] px-2.5 py-2 text-xs text-[#9a97ad]">
              <Search className="size-3.5" /> Search chats
            </div>
          </div>
          {chats.map((c) => (
            <div key={c.n} className={"flex gap-2.5 border-b border-[#f0eef6] px-3 py-3 " + (c.active ? "bg-[#f1ebff]" : "")}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e3f5f5] text-[11px] font-bold text-[#1f8a8a]">
                {c.n.split(" ").map((w) => w[0]).join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between text-[12.5px] font-semibold">
                  {c.n}
                  <span className="text-[10.5px] font-normal text-[#9a97ad]">{c.t}</span>
                </span>
                <span className="block truncate text-[11.5px] text-[#6b6880]">{c.m}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="hidden flex-col sm:flex">
          <div className="flex items-center gap-2 border-b border-[#e8e6f0] bg-white px-4 py-3">
            <span className="text-[13px] font-bold">Rami H.</span>
            <span className="rounded-full bg-[#e8f7ee] px-2 py-0.5 text-[10.5px] font-semibold text-[#16a34a]">24h window open</span>
          </div>
          <div className="flex flex-1 flex-col gap-2.5 p-4 text-[12.5px]">
            <div className="max-w-[70%] rounded-xl border border-[#e8e6f0] bg-white px-3 py-2">Hi, I&apos;m interested in an NFC card</div>
            <div className="max-w-[75%] self-end rounded-xl bg-[#7c4deb] px-3 py-2 text-white">
              Welcome! Metal cards are $60, gold and rose gold $70. Which one would you like?
              <span className="mt-1 block text-[10px] text-white/70">Welcome menu · read</span>
            </div>
            <div className="max-w-[70%] rounded-xl border border-[#e8e6f0] bg-white px-3 py-2">The gold one please! How long is delivery?</div>
            <div className="mt-auto flex items-center gap-2 rounded-xl border border-[#d9ccfb] bg-[#f1ebff] px-3 py-2 text-[11.5px] text-[#6a3bd9]">
              <Sparkles className="size-3.5 shrink-0" /> Suggested reply: “Delivery takes 3–5 working days in Lebanon.”
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage({ plans, settings, signedIn }: { plans: PlanRow[]; settings: LandingSettings; signedIn: boolean }) {
  const trialDays = settings.trial_days || 14;
  const seatPrice = settings.extra_seat_price != null ? formatPrice(settings.extra_seat_price) : null;
  const signups = settings.signups_enabled !== false;
  const startHref = signedIn ? "/dashboard" : signups ? "/signup" : "#contact";
  const startLabel = signedIn ? "Open your inbox" : signups ? `Start your ${trialDays}-day free trial` : "Contact us to get started";
  const popularId = plans.find((p) => p.id === "business")?.id ?? plans[1]?.id;
  const wa = settings.support_whatsapp;
  const waLink = wa ? `https://wa.me/${wa.replace(/[^\d]/g, "")}` : null;

  return (
    <div className="min-h-screen bg-white font-sans text-[#17142a] antialiased">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Hero */}
      <header className="relative overflow-hidden bg-[linear-gradient(180deg,#1b1330_0%,#120c22_100%)] text-white">
        <div aria-hidden className="pointer-events-none absolute top-24 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(124,77,235,0.45),transparent)]" />
        <nav aria-label="Main" className="relative mx-auto flex max-w-[1200px] items-center gap-6 px-6 py-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/brand/guardify-logo.png" alt="" width={34} height={34} className="brightness-0 invert" priority />
            <span className="hidden flex-col leading-tight min-[380px]:flex">
              <span className="text-[16px] font-bold">Guardify</span>
              <span className="text-[11px] font-medium text-[#a99fc4]">Inbox</span>
            </span>
          </Link>
          <div className="hidden flex-1 justify-end gap-7 text-sm font-medium text-[#cfc7e6] md:flex">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            <a href="#security" className="hover:text-white">Security</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </div>
          <div className="flex flex-1 items-center justify-end gap-3 md:flex-none">
            {signedIn ? null : (
              <Link href="/login" className="inline-flex h-10 items-center rounded-[10px] border border-white/20 bg-white/[0.08] px-3 text-sm font-semibold whitespace-nowrap hover:bg-white/15 sm:px-4">
                Sign in
              </Link>
            )}
            <Link href={startHref} className="inline-flex h-10 items-center rounded-[10px] bg-[#7c4deb] px-3 text-sm font-semibold whitespace-nowrap shadow-[0_4px_14px_rgba(124,77,235,0.35)] hover:bg-[#6a3bd9] sm:px-4">
              {signedIn ? "Open inbox" : signups ? <><span className="sm:hidden">Free trial</span><span className="hidden sm:inline">Start free trial</span></> : "Contact us"}
            </Link>
          </div>
        </nav>

        <div className="relative mx-auto flex max-w-[1200px] flex-col items-center px-6 pt-16 text-center sm:pt-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[12.5px] font-semibold text-[#d8ccfb]">
            <span className="size-1.5 rounded-full bg-[#a98bf2]" /> Built on the official WhatsApp Business Platform
          </span>
          <h1 className="mt-6 max-w-[16ch] text-[40px] leading-[1.08] font-extrabold tracking-[-0.03em] sm:text-[60px]">
            Run your customer conversations from one WhatsApp inbox
          </h1>
          <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-[#c6bddf] sm:text-lg">
            Chats, customers, deals, broadcasts and your team in one place. Answer faster, sell more, and see what every message costs.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={startHref} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#7c4deb] px-6 text-[15px] font-semibold shadow-[0_4px_14px_rgba(124,77,235,0.35)] hover:bg-[#6a3bd9] focus-visible:ring-4 focus-visible:ring-[#a98bf2]/50 focus-visible:outline-none">
              {startLabel} <ArrowRight className="size-4" />
            </Link>
            <a href="#pricing" className="inline-flex h-12 items-center rounded-xl border border-white/20 bg-white/[0.08] px-6 text-[15px] font-semibold hover:bg-white/15">
              See pricing
            </a>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13.5px] font-medium text-[#c6bddf]">
            {["No card needed", "Set up in an afternoon", "Cancel anytime"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="size-4 text-[#7ee0b0]" strokeWidth={2.4} /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-14 w-full">
            <ProductShot />
          </div>
        </div>
      </header>

      <main id="main">
        {/* Value strip (facts about the service, not customer logos) */}
        <section aria-label="Why Guardify Inbox" className="border-b border-[#e8e6f0] bg-[#fbfaff]">
          <div className="mx-auto grid max-w-[1200px] gap-6 px-6 py-7 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [MessageSquare, "Official WhatsApp API", "No bans from unofficial apps"],
              [Globe2, "Built in Lebanon", "By Guardify SAL, Beirut"],
              [Wallet, "Pay the way you pay", "Whish, OMT, bank transfer or cash"],
              [ShieldCheck, "Your data stays yours", "Isolated workspace, encrypted connections"],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof MessageSquare;
              return (
                <div key={t as string} className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e8e6f0] bg-white text-[#7c4deb]">
                    <I className="size-[19px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold">{t as string}</span>
                    <span className="block text-[12.5px] text-[#6b6880]">{d as string}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-8 bg-white px-6 py-24">
          <div className="mx-auto max-w-[1200px]">
            <div className="mx-auto max-w-[760px] text-center">
              <p className="text-xs font-bold tracking-[0.08em] text-[#7c4deb] uppercase">Everything in one place</p>
              <h2 className="mt-3 text-[32px] leading-tight font-bold tracking-tight sm:text-[40px]">One system for every customer conversation</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-[#6b6880]">Start with the inbox. Turn on the rest when your business needs it. Everything shares the same customers.</p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <div key={f.title} className="flex flex-col gap-3.5 rounded-2xl border border-[#e8e6f0] bg-white p-6">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-[#f1ebff] text-[#7c4deb]">
                    <f.icon className="size-[21px]" />
                  </span>
                  <h3 className="text-[17px] font-bold">{f.title}</h3>
                  <p className="text-sm leading-relaxed text-[#6b6880]">{f.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#d9ccfb] bg-[#fcfaff] px-6 py-5 text-center sm:flex-row sm:text-left">
              <span className="rounded-full bg-[#f1ebff] px-3 py-1 text-xs font-bold text-[#6a3bd9]">Coming next</span>
              <p className="text-sm text-[#3d3a52]">{COMING.join(" · ")}</p>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-[#fbfaff] px-6 py-24">
          <div className="mx-auto max-w-[1200px]">
            <div className="text-center">
              <p className="text-xs font-bold tracking-[0.08em] text-[#7c4deb] uppercase">How it works</p>
              <h2 className="mt-3 text-[32px] font-bold tracking-tight sm:text-[40px]">Live in an afternoon</h2>
            </div>
            <ol className="mt-12 grid gap-5 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex flex-col gap-3.5 rounded-2xl border border-[#e8e6f0] bg-white p-7">
                  <span className="flex size-10 items-center justify-center rounded-full bg-[#7c4deb] text-base font-bold text-white">{i + 1}</span>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="text-[14.5px] leading-relaxed text-[#6b6880]">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-8 bg-white px-6 py-24">
          <div className="mx-auto max-w-[1200px]">
            <div className="mx-auto max-w-[760px] text-center">
              <p className="text-xs font-bold tracking-[0.08em] text-[#7c4deb] uppercase">Pricing</p>
              <h2 className="mt-3 text-[32px] font-bold tracking-tight sm:text-[40px]">Simple plans that grow with you</h2>
              <p className="mt-4 text-[17px] text-[#6b6880]">
                Every plan starts with a free {trialDays}-day trial. Prices in US dollars. Pay 1, 3, 6 or 12 months at a time.
              </p>
            </div>
            <div className="mt-12 grid items-stretch gap-5 lg:grid-cols-3">
              {plans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  popular={p.id === popularId}
                  seatPrice={seatPrice}
                  cta={signedIn ? "Open your inbox" : signups ? "Start free trial" : "Contact us"}
                  ctaHref={formatPrice(p.price_monthly) ? startHref : "#contact"}
                />
              ))}
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {[
                [Users, "Extra team member", seatPrice ? `${seatPrice} per month on any plan` : "Available on any plan"],
                [Bot, "AI add-on", settings.ai_addon_note],
                [MessageSquare, "WhatsApp message fees", "Charged by Meta to your WhatsApp account. You see every cost in your dashboard."],
              ].map(([Icon, t, d]) => {
                const I = Icon as typeof Users;
                return (
                  <div key={t as string} className="flex items-center gap-3.5 rounded-2xl border border-[#e8e6f0] bg-[#fbfaff] px-5 py-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f1ebff] text-[#7c4deb]">
                      <I className="size-[19px]" />
                    </span>
                    <span>
                      <span className="block text-[14.5px] font-bold">{t as string}</span>
                      <span className="block text-[13px] text-[#6b6880]">{d as string}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="scroll-mt-8 bg-[#1b1330] px-6 py-24 text-white">
          <div className="mx-auto max-w-[1200px]">
            <div className="mx-auto max-w-[760px] text-center">
              <p className="text-xs font-bold tracking-[0.08em] text-[#a98bf2] uppercase">Security</p>
              <h2 className="mt-3 text-[32px] leading-tight font-bold tracking-tight sm:text-[40px]">Built so you can trust it with your customers</h2>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                [Lock, "Encrypted connections", "Every page and API call uses HTTPS, and WhatsApp messages travel on Meta's official, encrypted platform."],
                [ShieldCheck, "Isolated workspaces", "Database rules keep each business's data separate. Only people you invite can see your chats."],
                [Users, "Roles for your team", "Owner, admin, agent and viewer roles decide who can reply, send broadcasts or change settings."],
                [LifeBuoy, "Every staff action logged", "When Guardify support changes anything on your account, it is recorded in a log that cannot be edited."],
              ].map(([Icon, t, d]) => {
                const I = Icon as typeof Lock;
                return (
                  <div key={t as string} className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.05] p-6">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-[#7c4deb]/25 text-[#c9b6f7]">
                      <I className="size-[21px]" />
                    </span>
                    <h3 className="text-[17px] font-bold">{t as string}</h3>
                    <p className="text-sm leading-relaxed text-[#c6bddf]">{d as string}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-8 bg-white px-6 py-24">
          <div className="mx-auto max-w-[860px]">
            <div className="text-center">
              <p className="text-xs font-bold tracking-[0.08em] text-[#7c4deb] uppercase">FAQ</p>
              <h2 className="mt-3 text-[32px] font-bold tracking-tight sm:text-[40px]">Questions people ask us</h2>
            </div>
            <div className="mt-10 flex flex-col gap-3">
              {faq(trialDays).map((f, i) => (
                <details key={f.q} open={i === 0} className="group rounded-2xl border border-[#e8e6f0] bg-white px-6 py-5">
                  <summary className="flex cursor-pointer list-none items-center gap-3 text-base font-semibold [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">{f.q}</span>
                    <Plus className="size-5 text-[#6b6880] group-open:hidden" />
                    <Minus className="hidden size-5 text-[#7c4deb] group-open:block" />
                  </summary>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-[#6b6880]">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="contact" className="scroll-mt-8 bg-white px-6 pb-24">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-5 rounded-3xl bg-[linear-gradient(135deg,#6a3bd9,#4b2aa8)] px-8 py-14 text-center text-white">
            <h2 className="text-[28px] font-bold sm:text-4xl">Try {PRODUCT_NAME} free for {trialDays} days</h2>
            <p className="max-w-[60ch] text-[17px] text-[#e4dafc]">Full Business plan. No card needed. Talk to a real person in Beirut if you need help.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href={startHref} className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-[#17142a] hover:bg-[#f1ebff]">
                {signedIn ? "Open your inbox" : signups ? "Start free trial" : "Sign in"} <ArrowRight className="size-4" />
              </Link>
              {waLink ? (
                <a href={waLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold hover:bg-white/20">
                  Chat with us on WhatsApp
                </a>
              ) : settings.support_email ? (
                <a href={`mailto:${settings.support_email}`} className="inline-flex h-12 items-center rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold hover:bg-white/20">
                  Email us
                </a>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e8e6f0] px-6 py-7">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-3 text-[13px]">
          <span className="flex items-center gap-2.5">
            <Image src="/brand/guardify-logo.png" alt="Guardify" width={28} height={28} />
            <span className="text-[#6b6880]">© {new Date().getFullYear()} {COMPANY_NAME} · Beirut, Lebanon</span>
          </span>
          <span className="flex-1" />
          <Link href="/terms" className="font-medium text-[#3d3a52] hover:text-[#17142a]">Terms</Link>
          <Link href="/privacy" className="font-medium text-[#3d3a52] hover:text-[#17142a]">Privacy</Link>
          <Link href="/login" className="font-medium text-[#3d3a52] hover:text-[#17142a]">Sign in</Link>
          <a href="https://guardify.cloud" className="font-medium text-[#3d3a52] hover:text-[#17142a]">guardify.cloud</a>
        </div>
      </footer>
    </div>
  );
}
