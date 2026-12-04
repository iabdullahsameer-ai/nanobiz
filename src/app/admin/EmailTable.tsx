import Link from "next/link";
import { getMessages } from "@/i18n";
import type { EmailLogRow } from "@/lib/admin";
import { retryEmail } from "@/app/actions/admin";
import { SecondaryButton } from "@/components/ui";

const tone = { sent: "bg-lime text-ink", failed: "bg-red-100 text-red-900", pending: "bg-amber-100 text-amber-900" } as const;

export function EmailTable({ rows, returnTo, showBusiness = false }: { rows: EmailLogRow[]; returnTo: string; showBusiness?: boolean }) {
  const t = getMessages();
  const e = t.admin.emails;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  if (!rows.length) return <p className="text-sm text-ink-muted">{e.empty}</p>;

  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.id} className="rounded-xl border border-line bg-white p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">{e.kinds[r.kind as keyof typeof e.kinds] ?? r.kind}</p>
              <p className="mt-0.5 truncate text-ink-muted">{r.subject}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {e.to} <span dir="ltr">{r.to_email}</span> · {date.format(new Date(r.created_at))} · {e.attempts}: {r.attempts}
              </p>
              {r.status === "failed" && r.last_error && (
                <p dir="ltr" className="mt-1 break-all text-left text-xs text-red-800">
                  {r.last_error}
                </p>
              )}
              {showBusiness && r.request_id && (
                <Link href={`/admin/requests/${r.request_id}`} className="mt-1 me-3 inline-block text-xs font-semibold text-brand underline-offset-4 hover:underline">
                  {e.openRequest}
                </Link>
              )}
              {showBusiness && r.business_id && (
                <Link href={`/admin/businesses/${r.business_id}`} className="mt-1 inline-block text-xs font-semibold text-brand underline-offset-4 hover:underline">
                  {e.openBusiness}
                </Link>
              )}
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${tone[r.status]}`}>{e.status[r.status]}</span>
          </div>
          {r.status !== "sent" && (
            <form action={retryEmail} className="mt-3">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <SecondaryButton pendingLabel={t.common.loading}>{e.retry}</SecondaryButton>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
