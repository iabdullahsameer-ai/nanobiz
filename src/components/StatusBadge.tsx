import type { BusinessStatus } from "@/lib/business";

const styles: Record<BusinessStatus, string> = {
  draft: "bg-line text-ink",
  pending_review: "bg-amber-100 text-amber-900",
  approved: "bg-lime text-ink",
  rejected: "bg-red-100 text-red-900",
};

export function StatusBadge({ status, label }: { status: BusinessStatus; label: string }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${styles[status]}`}>{label}</span>;
}
