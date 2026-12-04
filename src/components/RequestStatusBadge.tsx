import type { RequestStatus } from "@/lib/requests";

const tone: Record<RequestStatus, string> = {
  new: "bg-lime text-ink",
  contacting: "bg-brand text-white",
  done: "bg-night text-white",
  cancelled: "bg-gray-200 text-ink",
};

export function RequestStatusBadge({ status, label }: { status: RequestStatus; label: string }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold ${tone[status]}`}>{label}</span>;
}
