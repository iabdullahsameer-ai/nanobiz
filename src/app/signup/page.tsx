import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";
import { countries } from "@/lib/countries";
import { getCurrentUser } from "@/lib/auth";
import { SignupForm } from "./SignupForm";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.signup.title };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/account");
  return (
    <AuthCard title={t.auth.signup.title} lead={t.auth.signup.lead}>
      <SignupForm m={t.auth.signup} common={t.common} countries={countries} />
    </AuthCard>
  );
}
