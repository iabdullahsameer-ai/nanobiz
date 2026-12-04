import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { requireAdmin } from "@/lib/admin";
import { adminListRequests, parseRequestStatus, REQUEST_STATUSES } from "@/lib/requests";
import { RequestList } from "../RequestList";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.requests.title, robots: { index: false } };

export default async function AdminRequests({ searchParams }: PageProps<"/admin/requests">) {
  await requireAdmin("/admin/requests");
  const status = parseRequestStatus((await searchParams).status);
  const items = await adminListRequests({ status });
  const a = t.admin.requests;
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-night hover:border-brand"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-night">{a.title}</h1>
        <p className="mt-2 text-ink-muted">{a.lead}</p>
      </div>
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link href="/admin/requests" className={chip(!status)} aria-current={!status ? "page" : undefined}>{a.filterAll}</Link>
        </li>
        {REQUEST_STATUSES.map((s) => (
          <li key={s}>
            <Link href={`/admin/requests?status=${s}`} className={chip(status === s)} aria-current={status === s ? "page" : undefined}>
              {t.requests.status[s]}
            </Link>
          </li>
        ))}
      </ul>
      <RequestList items={items} empty={a.empty} />
      {items.length >= 200 && <p className="text-xs text-ink-muted">{a.listLimit}</p>}
    </div>
  );
}
