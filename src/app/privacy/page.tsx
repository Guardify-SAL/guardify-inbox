import type { Metadata } from "next";

import { ServicePrivacy } from "@/components/legal/service-legal";
import { SAAS_MODE } from "@/lib/saas/mode";

// Public privacy policy for Guardify SAL's WhatsApp CRM deployment.
// Linked from the Meta app (App settings → Basic → Privacy Policy URL).
export const metadata: Metadata = {
  title: "Privacy Policy",
  robots: { index: true, follow: true },
};

const UPDATED = "9 December 2026";
const CONTACT = "cedric.kohof@guardify.cloud";

export default function PrivacyPage() {
  // The client service (inbox.guardify.cloud) has its own policy.
  if (SAAS_MODE) return <ServicePrivacy />;
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-foreground">
      <h1 className="text-3xl font-semibold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Guardify SAL · Last updated {UPDATED}
      </p>

      <Section title="Who we are">
        <p>
          This policy covers the WhatsApp customer messaging service that
          Guardify SAL (&ldquo;Guardify&rdquo;, &ldquo;we&rdquo;), a company
          based in Beirut, Lebanon, operates at whatsapp.guardify.cloud. We use
          it to communicate with our customers and prospective customers through
          the official WhatsApp Business Platform provided by Meta.
        </p>
      </Section>

      <Section title="Information we collect">
        <p>When you message us on WhatsApp, or we message you, we may process:</p>
        <ul>
          <li>your WhatsApp phone number and profile name;</li>
          <li>
            the content of messages you send us, including text, images,
            documents, voice notes and other attachments;
          </li>
          <li>
            message metadata such as timestamps and delivery and read status;
          </li>
          <li>
            details you choose to give us in conversation, such as your name,
            company or email address, and notes our team adds to help serve
            you.
          </li>
        </ul>
      </Section>

      <Section title="How we use it">
        <ul>
          <li>to reply to your questions and provide our services;</li>
          <li>to keep a record of our conversations and follow up on requests;</li>
          <li>
            to send you service updates and, where you have agreed to receive
            them, information about our products and offers;
          </li>
          <li>to keep the service secure and prevent misuse.</li>
        </ul>
        <p>We do not sell your personal information.</p>
      </Section>

      <Section title="Who we share it with">
        <p>
          We share information only with service providers that help us run
          this service, and only as needed:
        </p>
        <ul>
          <li>
            Meta Platforms (WhatsApp Business Platform), which delivers the
            messages;
          </li>
          <li>Supabase, which hosts our database and files;</li>
          <li>Hostinger, which hosts the application.</li>
        </ul>
        <p>
          If an AI reply assistant is enabled, message text may also be sent to
          the AI provider we have configured, solely to draft replies. We may
          also disclose information when required by law.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep conversations and contact details for as long as we have an
          active relationship with you, or as needed for legal and accounting
          purposes, and then delete them.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Access is limited to authorised Guardify staff. Data is encrypted in
          transit, and stored access tokens are encrypted at rest.
        </p>
      </Section>

      <Section title="Your choices and data deletion">
        <p>
          You can ask us at any time to access, correct or delete the
          information we hold about you, or to stop sending you messages. To
          stop marketing messages, reply STOP. To request deletion, email{" "}
          <a className="text-primary underline" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>{" "}
          from any address, or message us on WhatsApp, with the phone number
          concerned. We will confirm and complete the request within 30 days.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          We may update this policy. The date at the top shows when it last
          changed.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Guardify SAL, Beirut, Lebanon ·{" "}
          <a className="text-primary underline" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
        </p>
      </Section>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 space-y-3 leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
