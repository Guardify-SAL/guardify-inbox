import Link from "next/link";
import type { ReactNode } from "react";

import { COMPANY_NAME, PRODUCT_NAME } from "@/lib/saas/mode";

// Legal pages for the client service at inbox.guardify.cloud (SaaS mode).
// Drafted for Guardify SAL; have the company lawyer review before launch.

const UPDATED = "15 December 2026";
const CONTACT = "info@guardify.cloud";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 space-y-3 leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-foreground">
      <Link href="/" className="text-sm text-muted-foreground hover:underline">
        ← {PRODUCT_NAME}
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {COMPANY_NAME} · Last updated {UPDATED}
      </p>
      {children}
      <Section title="Contact">
        <p>
          {COMPANY_NAME}, Beirut, Lebanon ·{" "}
          <a className="text-primary underline" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
        </p>
      </Section>
    </main>
  );
}

export function ServicePrivacy() {
  return (
    <Shell title="Privacy Policy">
      <Section title="Who we are">
        <p>
          {PRODUCT_NAME} is a customer messaging service operated by {COMPANY_NAME} (&ldquo;Guardify&rdquo;,
          &ldquo;we&rdquo;), a company based in Beirut, Lebanon, at inbox.guardify.cloud. Businesses
          (&ldquo;customers&rdquo;) use it to manage their conversations on the official WhatsApp Business
          Platform provided by Meta.
        </p>
      </Section>
      <Section title="Our two roles">
        <ul>
          <li>
            <strong>For account data</strong> (the names, emails and billing details of the people who sign up
            and use {PRODUCT_NAME}), Guardify decides how the data is used and is responsible for it.
          </li>
          <li>
            <strong>For conversation data</strong> (the messages, contacts and files that our customers exchange
            with their own clients), we act only on our customer&rsquo;s instructions. Our customer is responsible
            for having a lawful basis to message their contacts.
          </li>
        </ul>
      </Section>
      <Section title="What we collect">
        <ul>
          <li>Account data: name, email address, password (stored hashed), workspace name and team roles.</li>
          <li>Billing data: chosen plan, payment amounts, methods and references you share with us.</li>
          <li>
            Conversation data: WhatsApp phone numbers, profile names, message content and attachments, delivery
            status, tags, notes and deals that our customers create.
          </li>
          <li>Technical data: log-in times, device and browser information and error logs, used to run the service securely.</li>
        </ul>
      </Section>
      <Section title="How we use it">
        <ul>
          <li>to provide, secure and support the service;</li>
          <li>to manage trials, plans and payments, and to contact you about your account;</li>
          <li>to improve the service using aggregated information that does not identify anyone.</li>
        </ul>
        <p>We do not sell personal data and we do not use our customers&rsquo; conversations for advertising.</p>
      </Section>
      <Section title="Who we share it with">
        <ul>
          <li>Meta, to send and receive WhatsApp messages through the WhatsApp Business Platform;</li>
          <li>our hosting and database providers, who store data on our behalf under contract;</li>
          <li>
            an AI provider, only when a customer turns on the AI add-on and connects their own AI provider account;
          </li>
          <li>authorities, only when the law requires it.</li>
        </ul>
      </Section>
      <Section title="Separation and security">
        <p>
          Each workspace is isolated from every other workspace. Access is limited to the members a customer
          invites, connections are encrypted, and sensitive credentials such as WhatsApp access tokens are stored
          encrypted.
        </p>
      </Section>
      <Section title="How long we keep it">
        <p>
          We keep data while the workspace is active. When a customer closes their workspace, or a workspace stays
          inactive after its plan ends, we delete or anonymise its data within 90 days, except billing records we
          must keep by law.
        </p>
      </Section>
      <Section title="Your rights">
        <p>
          You can ask to access, correct, export or delete your personal data by writing to us. If you are a contact
          of one of our customers, please contact that business first; we will help them answer your request.
        </p>
      </Section>
      <Section title="Changes">
        <p>We will post any change to this policy on this page and update the date above.</p>
      </Section>
    </Shell>
  );
}

export function ServiceTerms() {
  return (
    <Shell title="Terms of Service">
      <Section title="The service">
        <p>
          These terms govern your use of {PRODUCT_NAME}, provided by {COMPANY_NAME}. By creating a workspace you
          agree to them on behalf of yourself and the business you represent.
        </p>
      </Section>
      <Section title="Trial, plans and payment">
        <ul>
          <li>New workspaces get a free trial. No payment is needed during the trial.</li>
          <li>
            After the trial, a paid plan is required to keep sending messages and running automations. Plans are paid
            in advance, monthly or for several months, by Whish, OMT, bank transfer, cash or another method we
            accept.
          </li>
          <li>A plan is activated once we confirm your payment. Prices may change with 30 days&rsquo; notice.</li>
          <li>
            If a paid period ends without renewal, the workspace keeps working for a short grace period and then
            becomes read-only until it is renewed. Your data is not deleted at that point.
          </li>
          <li>Payments are non-refundable except where the law requires otherwise.</li>
        </ul>
      </Section>
      <Section title="WhatsApp and third-party costs">
        <p>
          WhatsApp conversation fees are charged by Meta to your WhatsApp Business account and are not included in
          your plan. When you use the AI add-on, AI usage is billed to you directly by the AI provider you connect.
          You must follow Meta&rsquo;s WhatsApp Business policies and commerce policy.
        </p>
      </Section>
      <Section title="Acceptable use">
        <ul>
          <li>Only message people who agreed to hear from you, and honour opt-out requests.</li>
          <li>No spam, scams, illegal content, or content that breaks Meta&rsquo;s policies.</li>
          <li>Do not try to access other workspaces, overload the service or reverse-engineer it.</li>
        </ul>
        <p>We may suspend a workspace that breaks these rules or puts the service or its users at risk.</p>
      </Section>
      <Section title="Your data">
        <p>
          You own your data. We process it to provide the service as described in our{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
          . You can export your contacts and ask us to delete your workspace at any time.
        </p>
      </Section>
      <Section title="API and integrations">
        <p>
          Enterprise workspaces may use the {PRODUCT_NAME} API and webhooks within reasonable rate limits. API keys
          must be kept secret; you are responsible for activity under your keys.
        </p>
      </Section>
      <Section title="Availability and liability">
        <p>
          We work to keep the service available and secure, but it is provided &ldquo;as is&rdquo;. Delivery of
          WhatsApp messages depends on Meta. To the extent the law allows, our total liability is limited to the
          amount you paid us in the three months before the claim.
        </p>
      </Section>
      <Section title="Ending the service">
        <p>
          You can stop at any time by not renewing. We may end the service with 30 days&rsquo; notice. These terms
          are governed by the laws of Lebanon, and the courts of Beirut have jurisdiction.
        </p>
      </Section>
    </Shell>
  );
}
