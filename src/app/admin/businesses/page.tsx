import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { listBusinesses, parseStatus, requireAdmin } from "@/lib/admin";
import { STATUSES } from "@/lib/business";
import { BusinessList } from "../BusinessList";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.allTitle, robots: { index: false } };

export default async function AllBusinesses({ searchParams }: PageProps<"/admin/businesses">) {
  await requireAdmin("/admin/businesses");
  const status = parseStatus((await searchParams).status);
  const items = await listBusinesses({ status });
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-night hover:border-brand"}`;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-night">{t.admin.allTitle}</h1>
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link href="/admin/businesses" className={chip(!status)} aria-current={!status ? "page" : undefined}>
            {t.admin.filterAll}
          </Link>
        </li>
        {STATUSES.map((s) => (
          <li key={s}>
            <Link href={`/admin/businesses?status=${s}`} className={chip(status === s)} aria-current={status === s ? "page" : undefined}>
              {t.status[s]}
            </Link>
          </li>
        ))}
      </ul>
      <BusinessList items={items} empty={t.admin.allEmpty} />
    </div>
  );
}
