import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { failedEmailCount, requireAdmin, statusCounts } from "@/lib/admin";
import { STATUSES } from "@/lib/business";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.summaryTitle, robots: { index: false } };

export default async function AdminSummary() {
  await requireAdmin();
  const [counts, failed] = await Promise.all([statusCounts(), failedEmailCount()]);
  const a = t.admin;
  const fmt = new Intl.NumberFormat("ar-EG");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-night">{a.summaryTitle}</h1>
        <p className="mt-2 text-ink-muted">{a.summaryLead}</p>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STATUSES.map((s) => (
          <li key={s}>
            <Link
              href={`/admin/businesses?status=${s}`}
              className={`block rounded-2xl border p-5 hover:border-brand ${s === "pending_review" && counts[s] > 0 ? "border-lime bg-lime/30" : "border-line bg-white"}`}
            >
              <span className="block text-3xl font-bold text-night">{fmt.format(counts[s])}</span>
              <span className="mt-1 block text-sm text-ink-muted">{t.status[s]}</span>
            </Link>
          </li>
        ))}
      </ul>

      {counts.pending_review > 0 && (
        <Link href="/admin/review" className="inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-hover">
          {a.pendingCta} ({fmt.format(counts.pending_review)})
        </Link>
      )}

      <section className={`rounded-2xl border p-5 ${failed > 0 ? "border-red-300 bg-red-50 text-red-900" : "border-line bg-white"}`}>
        <h2 className="font-bold">{a.navEmails}</h2>
        <p className="mt-1 text-sm">
          {failed > 0 ? (
            <Link href="/admin/emails?status=failed" className="font-semibold underline underline-offset-4">
              {a.failedEmails.replace("{n}", fmt.format(failed))}
            </Link>
          ) : (
            a.noFailedEmails
          )}
        </p>
      </section>
    </div>
  );
}
