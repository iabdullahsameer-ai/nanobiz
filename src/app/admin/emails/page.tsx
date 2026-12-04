import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { listEmails, requireAdmin } from "@/lib/admin";
import { Alert } from "@/components/ui";
import { EmailTable } from "../EmailTable";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.emails.title, robots: { index: false } };

export default async function EmailsPage({ searchParams }: PageProps<"/admin/emails">) {
  await requireAdmin("/admin/emails");
  const sp = await searchParams;
  const failedOnly = sp.status === "failed";
  const rows = await listEmails(failedOnly ? "failed" : null);
  const e = t.admin.emails;
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-night hover:border-brand"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-night">{e.title}</h1>
        <p className="mt-2 text-ink-muted">{e.lead}</p>
      </div>
      {sp.retry === "sent" && <Alert tone="success">{e.retrySent}</Alert>}
      {sp.retry === "failed" && <Alert tone="error">{e.retryFailed}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/emails" className={chip(!failedOnly)}>{e.filterAll}</Link>
        <Link href="/admin/emails?status=failed" className={chip(failedOnly)}>{e.filterFailed}</Link>
      </div>
      <EmailTable rows={rows} returnTo={failedOnly ? "/admin/emails?status=failed" : "/admin/emails"} showBusiness />
    </div>
  );
}
