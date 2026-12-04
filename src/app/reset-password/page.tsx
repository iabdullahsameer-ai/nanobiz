import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { ResetForm } from "./ResetForm";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.reset.title, robots: { index: false } };

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <AuthCard title={t.auth.reset.title} lead={t.auth.reset.noSession}>
        <Link href="/forgot-password" className="font-semibold text-brand underline-offset-4 hover:underline">
          {t.auth.reset.forgotLink}
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t.auth.reset.title}>
      <ResetForm m={t.auth.reset} hint={t.auth.signup.passwordHint} common={t.common} />
    </AuthCard>
  );
}
