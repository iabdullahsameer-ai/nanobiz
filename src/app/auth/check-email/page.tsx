import type { Metadata } from "next";
import { AuthCard } from "@/components/AuthCard";
import { ResendConfirmForm } from "@/components/ResendConfirmForm";
import { getMessages } from "@/i18n";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.checkEmail.title, robots: { index: false } };

export default function CheckEmailPage() {
  const m = t.auth.checkEmail;
  return (
    <AuthCard title={m.title} lead={m.body}>
      <p className="text-sm text-ink-muted">{m.spam}</p>
      <div className="mt-6 border-t border-line pt-6">
        <h2 className="mb-3 font-semibold">{m.resendTitle}</h2>
        <ResendConfirmForm label={m.resend} pendingLabel={t.common.loading} />
      </div>
    </AuthCard>
  );
}
