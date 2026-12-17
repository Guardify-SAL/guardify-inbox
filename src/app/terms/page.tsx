import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ServiceTerms } from "@/components/legal/service-legal";
import { SAAS_MODE } from "@/lib/saas/mode";

export const metadata: Metadata = {
  title: "Terms of Service",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  if (!SAAS_MODE) notFound();
  return <ServiceTerms />;
}
