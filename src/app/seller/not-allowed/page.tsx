import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";

const t = getMessages();
export const metadata: Metadata = { title: t.seller.dashTitle, robots: { index: false } };

export default function NotSellerPage() {
  return (
    <AuthCard title={t.seller.dashTitle} lead={t.seller.notSeller}>
      <Link href="/account" className="font-semibold text-brand underline-offset-4 hover:underline">
        {t.authNav.account}
      </Link>
    </AuthCard>
  );
}
