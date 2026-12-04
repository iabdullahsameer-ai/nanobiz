import type { Metadata } from "next";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";
import { ForgotForm } from "./ForgotForm";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.forgot.title };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title={t.auth.forgot.title} lead={t.auth.forgot.lead}>
      <ForgotForm m={t.auth.forgot} pending={t.common.loading} />
    </AuthCard>
  );
}
