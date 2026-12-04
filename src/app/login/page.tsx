import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { getMessages } from "@/i18n";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

const t = getMessages();
export const metadata: Metadata = { title: t.auth.login.title };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthCard title={t.auth.login.title}>
      <LoginForm m={t.auth.login} common={t.common} next={next} />
    </AuthCard>
  );
}
