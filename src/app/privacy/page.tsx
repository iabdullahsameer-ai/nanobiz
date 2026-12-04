import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { LegalPage } from "@/components/LegalPage";

const doc = getMessages().legal.privacy;
export const metadata: Metadata = { title: doc.title, description: doc.metaDescription };

export default function Page() {
  return <LegalPage doc={doc} />;
}
