import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { requireSeller } from "@/lib/seller";
import { sellerRequests } from "@/lib/requests";
import { countryName } from "@/lib/countries";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";

const t = getMessages();
export const metadata: Metadata = { title: t.sellerRequests.title, robots: { index: false } };

export default async function SellerRequestsPage() {
  await requireSeller("/seller/requests");
  const items = await sellerRequests();
  const s = t.sellerRequests;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/seller" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {s.back}</Link>
      <div>
        <h1 className="text-3xl font-bold text-night">{s.title}</h1>
        <p className="mt-2 text-ink-muted">{s.lead}</p>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-ink-muted">{s.empty}</div>
      ) : (
        <ul className="space-y-3">
          {items.map((q) => (
            <li key={q.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">
                    <Link href={`/seller/${q.business_id}`} className="hover:text-brand">{q.business_title ?? t.seller.untitled}</Link>
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    {s.buyerFrom.replace("{country}", countryName(q.buyer_country))} · {date.format(new Date(q.created_at))}
                  </p>
                </div>
                <RequestStatusBadge status={q.status} label={t.requests.status[q.status]} />
              </div>
              <p className="mt-3 text-xs text-ink-muted">{s.message}</p>
              <p className="mt-1 text-sm whitespace-pre-wrap break-words">{q.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
