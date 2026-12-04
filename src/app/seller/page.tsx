import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { listMyBusinesses, requireSeller } from "@/lib/seller";
import { createBusiness, deleteDraft } from "@/app/actions/business";
import { MAX_BUSINESSES, type BusinessStatus, type Rating } from "@/lib/business";
import { StatusBadge } from "@/components/StatusBadge";
import { RatingBadge } from "@/components/RatingBadge";
import { Alert } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { OPEN_STATUSES, sellerRequests } from "@/lib/requests";

const t = getMessages();
export const metadata: Metadata = { title: t.seller.dashTitle, robots: { index: false } };

export default async function SellerDashboard({ searchParams }: PageProps<"/seller">) {
  const user = await requireSeller();
  const sp = await searchParams;
  const [items, requests] = await Promise.all([listMyBusinesses(user.id), sellerRequests()]);
  const openRequests = requests.filter((r) => OPEN_STATUSES.includes(r.status)).length;
  const s = t.seller;
  const atLimit = items.length >= MAX_BUSINESSES;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-night">{s.dashTitle}</h1>
          <p className="mt-2 text-ink-muted">{s.dashLead}</p>
        </div>
        {!atLimit && (
          <form action={createBusiness}>
            <button className="inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-hover">+ {s.add}</button>
          </form>
        )}
      </div>

      <Link
        href="/seller/requests"
        className={`flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-2xl border px-5 py-3 font-semibold hover:border-brand ${openRequests > 0 ? "border-lime bg-lime/30" : "border-line bg-white"}`}
      >
        <span>{t.sellerRequests.dashLink}</span>
        <span className="text-sm text-ink-muted">{t.sellerRequests.openCount.replace("{n}", new Intl.NumberFormat("ar-EG").format(openRequests))}</span>
      </Link>

      {(sp.limit === "1" || atLimit) && <Alert tone="info">{s.limitReached}</Alert>}
      {sp.error === "1" && <Alert tone="error">{t.errors.generic}</Alert>}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-ink-muted">{s.empty}</div>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{b.title ?? s.untitled}</h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    {b.category ? t.categories[b.category as keyof typeof t.categories] : ""}
                    {b.governorate ? ` · ${t.governorates[b.governorate as keyof typeof t.governorates]}` : ""}
                    {` · ${s.updated}: ${date.format(new Date(b.updated_at))}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {b.status === "approved" && b.rating && <RatingBadge label={t.ratings[b.rating as Rating]} />}
                  <StatusBadge status={b.status as BusinessStatus} label={t.status[b.status as BusinessStatus]} />
                </div>
              </div>
              {b.status === "rejected" && b.rejection_reason && (
                <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">
                  <span className="font-semibold">{s.rejectedReason}: </span>
                  {b.rejection_reason}
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={`/seller/${b.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
                  {s.open}
                </Link>
                {b.status === "draft" && (
                  <form action={deleteDraft}>
                    <input type="hidden" name="id" value={b.id} />
                    <ConfirmSubmit message={s.deleteConfirm} className="min-h-11 px-3 text-sm font-semibold text-red-700">
                      {s.delete}
                    </ConfirmSubmit>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
