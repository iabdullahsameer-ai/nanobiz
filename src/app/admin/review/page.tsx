import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { listBusinesses, requireAdmin } from "@/lib/admin";
import { BusinessList } from "../BusinessList";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.reviewTitle, robots: { index: false } };

export default async function ReviewQueue() {
  await requireAdmin("/admin/review");
  const items = await listBusinesses({ status: "pending_review", oldestFirst: true });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-night">{t.admin.reviewTitle}</h1>
        <p className="mt-2 text-ink-muted">{t.admin.reviewLead}</p>
      </div>
      <BusinessList items={items} empty={t.admin.reviewEmpty} />
    </div>
  );
}
