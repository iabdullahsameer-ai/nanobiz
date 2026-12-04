import Link from "next/link";
import { getMessages } from "@/i18n";
import type { AdminRequestRow } from "@/lib/requests";
import { countryName } from "@/lib/countries";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";

export function RequestList({ items, empty }: { items: AdminRequestRow[]; empty: string }) {
  const t = getMessages();
  const a = t.admin.requests;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  if (!items.length) return <p className="rounded-2xl border border-dashed border-line p-8 text-center text-ink-muted">{empty}</p>;
  return (
    <ul className="space-y-2">
      {items.map((r) => (
        <li key={r.id}>
          <Link href={`/admin/requests/${r.id}`} className="block rounded-2xl border border-line bg-white p-4 hover:border-brand">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-bold">{r.business?.title ?? "—"}</p>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {a.buyer}: {r.buyer?.full_name ?? "—"} · {r.buyer ? countryName(r.buyer.country) : ""}
                  {r.buyer?.suspended_at ? ` · ${a.suspended}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">{a.createdAt}: {date.format(new Date(r.created_at))}</p>
              </div>
              <RequestStatusBadge status={r.status} label={t.requests.status[r.status]} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
