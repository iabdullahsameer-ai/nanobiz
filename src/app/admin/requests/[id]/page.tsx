import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { requireAdmin } from "@/lib/admin";
import { adminGetRequest, REQUEST_STATUSES } from "@/lib/requests";
import { countryName } from "@/lib/countries";
import { adminSetRequestStatus } from "@/app/actions/requests";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { Alert, SubmitButton } from "@/components/ui";
import { EmailTable } from "../../EmailTable";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.requests.title, robots: { index: false } };

export default async function AdminRequestPage({ params, searchParams }: PageProps<"/admin/requests/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/requests/${id}`);
  const sp = await searchParams;
  const data = await adminGetRequest(id);
  if (!data) notFound();
  const { request: r, buyerEmail, buyerPhone, seller, emails } = data;
  const a = t.admin.requests;
  const R = t.requests;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  const waLink = r.contact_method === "whatsapp" ? `https://wa.me/${r.contact_value.replace(/^\+/, "")}` : null;
  const contactHref = r.contact_method === "email" ? `mailto:${r.contact_value}` : waLink ?? `tel:${r.contact_value}`;

  return (
    <div className="space-y-5">
      <Link href="/admin/requests" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {a.back}</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-night sm:text-3xl">{r.business?.title ?? "—"}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {a.createdAt}: {date.format(new Date(r.created_at))} · {a.changedAt}: {date.format(new Date(r.status_changed_at))}
          </p>
        </div>
        <RequestStatusBadge status={r.status} label={R.status[r.status]} />
      </div>

      {sp.done === "1" && <Alert tone="success">{a.saved}</Alert>}
      {sp.error === "clash" && <Alert tone="error">{a.reopenClash}</Alert>}
      {sp.error === "generic" && <Alert tone="error">{t.errors.generic}</Alert>}
      {sp.retry === "sent" && <Alert tone="success">{t.admin.emails.retrySent}</Alert>}
      {sp.retry === "failed" && <Alert tone="error">{t.admin.emails.retryFailed}</Alert>}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border-2 border-lime bg-white p-5">
          <h2 className="mb-3 text-lg font-bold text-night">{a.buyer}</h2>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-ink-muted">{a.buyer}</dt>
              <dd className="font-semibold">
                {r.buyer ? <Link href={`/admin/users/${r.buyer.id}`} className="text-brand hover:underline">{r.buyer.full_name}</Link> : "—"}
                {r.buyer && ` · ${countryName(r.buyer.country)}`}
                {r.buyer?.suspended_at && <span className="ms-2 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-900">{a.suspended}</span>}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.contact}</dt>
              <dd className="font-bold">
                {R.methods[r.contact_method]}:{" "}
                <a href={contactHref} target={waLink ? "_blank" : undefined} rel={waLink ? "noopener noreferrer" : undefined} dir="ltr" className="text-brand underline">
                  {r.contact_value}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.accountEmail}</dt>
              <dd dir="ltr" className="text-end">{buyerEmail}</dd>
            </div>
            {buyerPhone && (
              <div>
                <dt className="text-ink-muted">{a.accountPhone}</dt>
                <dd dir="ltr" className="text-end">{buyerPhone}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-3 text-lg font-bold text-night">{a.business}</h2>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-ink-muted">{a.business}</dt>
              <dd className="font-semibold">
                {r.business ? <Link href={`/admin/businesses/${r.business.id}`} className="text-brand hover:underline">{r.business.title}</Link> : "—"}
                {r.business && ` · ${t.status[r.business.status as keyof typeof t.status]}`}
              </dd>
            </div>
            {seller && (
              <div>
                <dt className="text-ink-muted">{a.seller}</dt>
                <dd className="font-semibold">
                  <Link href={`/admin/users/${seller.id}`} className="text-brand hover:underline">{seller.full_name}</Link>
                  {seller.phone && <span dir="ltr" className="ms-2 font-normal">{seller.phone}</span>}
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-2 text-lg font-bold text-night">{a.message}</h2>
        <p className="text-sm whitespace-pre-wrap break-words">{r.message}</p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 text-lg font-bold text-night">{a.statusTitle}</h2>
        {r.status === "cancelled" && r.cancelled_by && <p className="mb-3 text-sm text-ink-muted">{a.cancelledBy[r.cancelled_by]}</p>}
        <form action={adminSetRequestStatus} className="space-y-4">
          <input type="hidden" name="id" value={r.id} />
          <div className="grid gap-2 sm:grid-cols-4">
            {REQUEST_STATUSES.map((s) => (
              <label key={s} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm has-[:checked]:border-brand has-[:checked]:bg-lime/40">
                <input type="radio" name="status" value={s} required defaultChecked={r.status === s} className="accent-brand" />
                {R.status[s]}
              </label>
            ))}
          </div>
          <SubmitButton pendingLabel={t.common.loading} className="sm:w-auto">{a.save}</SubmitButton>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 text-lg font-bold text-night">{a.emails}</h2>
        <EmailTable rows={emails} returnTo={`/admin/requests/${r.id}`} />
      </section>
    </div>
  );
}
