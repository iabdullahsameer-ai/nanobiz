import Link from "next/link";
import { getMessages } from "@/i18n";
import type { AdminListItem } from "@/lib/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { RatingBadge } from "@/components/RatingBadge";

export function BusinessList({ items, empty }: { items: AdminListItem[]; empty: string }) {
  const t = getMessages();
  const a = t.admin;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  const money = new Intl.NumberFormat("ar-EG");

  if (!items.length) return <div className="rounded-2xl border border-dashed border-line p-10 text-center text-ink-muted">{empty}</div>;

  return (
    <>
      <ul className="space-y-3">
        {items.map((b) => (
          <li key={b.id} className="rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold">{b.title ?? t.seller.untitled}</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  {[
                    b.category && t.categories[b.category as keyof typeof t.categories],
                    b.governorate && t.governorates[b.governorate as keyof typeof t.governorates],
                    b.owner?.full_name && `${a.owner}: ${b.owner.full_name}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {b.asking_price_egp != null && `${a.price}: ${money.format(b.asking_price_egp)} ${a.egp} · `}
                  {b.status === "pending_review" && b.submitted_at
                    ? `${a.submittedAt}: ${date.format(new Date(b.submitted_at))}`
                    : `${a.updatedAt}: ${date.format(new Date(b.updated_at))}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {b.status === "approved" && b.rating && <RatingBadge label={t.ratings[b.rating]} />}
                <StatusBadge status={b.status} label={t.status[b.status]} />
              </div>
            </div>
            <Link href={`/admin/businesses/${b.id}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
              {a.open}
            </Link>
          </li>
        ))}
      </ul>
      {items.length >= 200 && <p className="text-xs text-ink-muted">{a.listLimit}</p>}
    </>
  );
}
