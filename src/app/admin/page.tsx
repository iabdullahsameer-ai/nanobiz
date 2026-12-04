import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { failedEmailCount, requireAdmin, statusCounts, userCount } from "@/lib/admin";
import { requestCounts } from "@/lib/requests";
import { STATUSES } from "@/lib/business";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.summaryTitle, robots: { index: false } };

export default async function AdminSummary() {
  await requireAdmin();
  const [counts, failed, reqs, users] = await Promise.all([statusCounts(), failedEmailCount(), requestCounts(), userCount()]);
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

      <div className="grid gap-3 sm:grid-cols-2">
        <section className={`rounded-2xl border p-5 ${reqs.new > 0 ? "border-lime bg-lime/30" : "border-line bg-white"}`}>
          <h2 className="font-bold">{a.navRequests}</h2>
          <p className="mt-1 text-sm">
            {reqs.new > 0 ? (
              <Link href="/admin/requests?status=new" className="font-semibold underline underline-offset-4">
                {a.newRequests}: {fmt.format(reqs.new)}
              </Link>
            ) : (
              a.noNewRequests
            )}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {t.requests.status.contacting}: {fmt.format(reqs.contacting)} · {t.requests.status.done}: {fmt.format(reqs.done)}
          </p>
        </section>
        <Link href="/admin/users" className="block rounded-2xl border border-line bg-white p-5 hover:border-brand">
          <span className="block text-3xl font-bold text-night">{fmt.format(users)}</span>
          <span className="mt-1 block text-sm text-ink-muted">{a.usersCount} · {a.navUsers}</span>
        </Link>
      </div>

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
