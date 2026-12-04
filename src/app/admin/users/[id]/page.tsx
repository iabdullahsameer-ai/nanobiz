import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { getUser, requireAdmin } from "@/lib/admin";
import { adminListRequests } from "@/lib/requests";
import { countryName } from "@/lib/countries";
import { deleteUserForGood, setUserSuspended } from "@/app/actions/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { RequestList } from "../../RequestList";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.users.title, robots: { index: false } };

export default async function AdminUserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  const me = await requireAdmin(`/admin/users/${id}`);
  const sp = await searchParams;
  const data = await getUser(id);
  if (!data) notFound();
  const { profile: p, email, confirmed, lastSignIn, businesses } = data;
  const requests = p.is_buyer ? await adminListRequests({ buyerId: p.id }) : [];
  const u = t.admin.users;
  const m = t.account;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  const roles = [p.is_admin && m.roleAdmin, p.is_seller && m.roleSeller, p.is_buyer && m.roleBuyer].filter(Boolean).join(" · ");
  const canSuspend = !p.is_admin && p.id !== me.id;

  return (
    <div className="space-y-5">
      <Link href="/admin/users" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {u.back}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-night sm:text-3xl">{p.full_name}</h1>
        {p.suspended_at && (
          <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-900">
            {u.suspendedSince.replace("{date}", date.format(new Date(p.suspended_at)))}
          </span>
        )}
      </div>

      {sp.done === "suspended" && <Alert tone="success">{u.suspendedDone}</Alert>}
      {sp.done === "restored" && <Alert tone="success">{u.restoredDone}</Alert>}
      {sp.error === "admin" && <Alert tone="error">{u.adminNote}</Alert>}
      {sp.error === "generic" && <Alert tone="error">{t.errors.generic}</Alert>}

      {p.deletion_requested_at && canSuspend && (
        <section className="rounded-2xl border border-red-300 bg-red-50 p-5 text-red-950">
          <h2 className="font-bold">{u.deletionTitle.replace("{date}", date.format(new Date(p.deletion_requested_at)))}</h2>
          <p className="mt-1 text-sm">{u.deletionBody}</p>
          <form action={deleteUserForGood} className="mt-3">
            <input type="hidden" name="id" value={p.id} />
            <ConfirmSubmit message={u.deleteConfirm} className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-800">
              {u.deleteForGood}
            </ConfirmSubmit>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-white p-5">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt className="text-ink-muted">{u.email}</dt><dd dir="ltr" className="text-end font-medium sm:text-start">{email}</dd></div>
          <div><dt className="text-ink-muted">{u.phone}</dt><dd dir="ltr" className="text-end font-medium sm:text-start">{p.phone ?? "—"}</dd></div>
          <div><dt className="text-ink-muted">{u.country}</dt><dd className="font-medium">{countryName(p.country)}</dd></div>
          <div><dt className="text-ink-muted">{u.roles}</dt><dd className="font-medium">{roles}</dd></div>
          <div><dt className="text-ink-muted">{u.joined}</dt><dd className="font-medium">{date.format(new Date(p.created_at))} · {confirmed ? u.confirmed : u.notConfirmed}</dd></div>
          <div><dt className="text-ink-muted">{u.lastSignIn}</dt><dd className="font-medium">{lastSignIn ? date.format(new Date(lastSignIn)) : u.never}</dd></div>
        </dl>
        <div className="mt-5">
          {canSuspend ? (
            <form action={setUserSuspended}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="suspend" value={p.suspended_at ? "0" : "1"} />
              <ConfirmSubmit
                message={p.suspended_at ? u.restoreConfirm : u.suspendConfirm}
                className={`inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold ${p.suspended_at ? "bg-brand text-white hover:bg-brand-hover" : "border border-red-300 text-red-800 hover:bg-red-50"}`}
              >
                {p.suspended_at ? u.restore : u.suspend}
              </ConfirmSubmit>
            </form>
          ) : (
            <p className="text-sm text-ink-muted">{u.adminNote}</p>
          )}
        </div>
      </section>

      {p.is_seller && (
        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-3 text-lg font-bold text-night">{u.businesses}</h2>
          {businesses.length === 0 ? (
            <p className="text-sm text-ink-muted">{u.none}</p>
          ) : (
            <ul className="space-y-2">
              {businesses.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/businesses/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 hover:border-brand">
                    <span className="font-semibold">{b.title ?? t.seller.untitled}</span>
                    <StatusBadge status={b.status} label={t.status[b.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {p.is_buyer && (
        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-3 text-lg font-bold text-night">{u.requests}</h2>
          <RequestList items={requests} empty={u.none} />
        </section>
      )}
    </div>
  );
}
