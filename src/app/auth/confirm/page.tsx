import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";
import { ConfirmForm } from "./ConfirmForm";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.confirm.title, robots: { index: false } };

const TYPES = new Set(["signup", "recovery", "email_change", "email"]);

/**
 * Email links land here. The token is only used when the person presses the button,
 * so email security scanners that open links can't consume it.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const sp = await searchParams;
  const tokenHash = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const m = t.auth.confirm;

  if (!tokenHash || !TYPES.has(type)) {
    return (
      <AuthCard title={m.invalidTitle} lead={m.invalidBody}>
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/login" className="text-brand underline-offset-4 hover:underline">
            {t.authNav.login}
          </Link>
          <Link href="/forgot-password" className="text-brand underline-offset-4 hover:underline">
            {t.auth.reset.forgotLink}
          </Link>
        </div>
      </AuthCard>
    );
  }

  const body = type === "recovery" ? m.recoveryBody : type === "email_change" ? m.emailChangeBody : m.signupBody;
  return (
    <AuthCard title={m.title} lead={body}>
      <ConfirmForm
        tokenHash={tokenHash}
        type={type}
        submit={m.submit}
        pending={t.common.loading}
        forgotLabel={t.auth.reset.forgotLink}
        loginLabel={t.authNav.login}
      />
    </AuthCard>
  );
}
