import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { requireUser } from "@/lib/auth";
import { myRequests, OPEN_STATUSES } from "@/lib/requests";
import { cancelPurchaseRequest } from "@/app/actions/requests";
import { AuthCard } from "@/components/AuthCard";
import { Alert } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";

const t = getMessages();
export const metadata: Metadata = { title: t.requests.title, robots: { index: false } };

export default async function MyRequestsPage({ searchParams }: PageProps<"/requests">) {
  const user = await requireUser("/requests");
  const sp = await searchParams;
  const r = t.requests;

  if (!user.profile?.is_buyer) {
    return (
      <AuthCard title={r.title} lead={r.sellerOnly}>
        <Link href="/businesses" className="font-semibold text-brand underline-offset-4 hover:underline">{r.browse}</Link>
      </AuthCard>
    );
  }

  const items = await myRequests(user);
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <h1 className="text-3xl font-bold text-night">{r.title}</h1>
        <p className="mt-2 text-ink-muted">{r.lead}</p>
      </div>
      {sp.cancelled === "1" && <Alert tone="success">{r.cancelledDone}</Alert>}
      {sp.error === "1" && <Alert tone="error">{t.errors.generic}</Alert>}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="text-ink-muted">{r.empty}</p>
          <Link href="/businesses" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">{r.browse}</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((q) => (
            <li key={q.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">
                    {q.business_title ? (
                      <Link href={`/businesses/${q.business_id}`} className="hover:text-brand">{q.business_title}</Link>
                    ) : (
                      <span className="text-ink-muted">{r.businessGone}</span>
                    )}
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">{r.sentAt}: {date.format(new Date(q.created_at))}</p>
                </div>
                <RequestStatusBadge status={q.status} label={r.status[q.status]} />
              </div>
              <p className="mt-3 text-sm">
                {r.statusHelp[q.status]} {q.status === "cancelled" && q.cancelled_by ? r.cancelledBy[q.cancelled_by] : ""}
              </p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
                <dt className="text-ink-muted">{r.contactVia}</dt>
                <dd>
                  {r.methods[q.contact_method]}: <span dir="ltr">{q.contact_value}</span>
                </dd>
                <dt className="text-ink-muted">{r.yourMessage}</dt>
                <dd className="whitespace-pre-wrap break-words">{q.message}</dd>
              </dl>
              {OPEN_STATUSES.includes(q.status) && (
                <form action={cancelPurchaseRequest} className="mt-4">
                  <input type="hidden" name="id" value={q.id} />
                  <ConfirmSubmit message={r.cancelConfirm} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50">
                    {r.cancel}
                  </ConfirmSubmit>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
