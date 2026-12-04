import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { getMessages } from "@/i18n";
import { listUsers, requireAdmin, USER_FILTERS, type UserFilter } from "@/lib/admin";
import { countryName } from "@/lib/countries";
import { Alert } from "@/components/ui";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.users.title, robots: { index: false } };

export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin("/admin/users");
  const sp = await searchParams;
  const filter = typeof sp.filter === "string" && (USER_FILTERS as readonly string[]).includes(sp.filter) ? (sp.filter as UserFilter) : null;
  // characters with a meaning in PostgREST filters are dropped
  const q = typeof sp.q === "string" ? sp.q.replace(/[,()*%\\:."'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const { items, total } = await listUsers({ filter, q });
  const u = t.admin.users;
  const m = t.account;
  const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });
  const fmt = new Intl.NumberFormat("ar-EG");
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-night hover:border-brand"}`;
  const href = (f: UserFilter | null) => `/admin/users${f || q ? `?${new URLSearchParams({ ...(f ? { filter: f } : {}), ...(q ? { q } : {}) })}` : ""}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-night">{u.title} <span className="text-lg text-ink-muted">({fmt.format(total)})</span></h1>
        <p className="mt-2 text-ink-muted">{u.lead}</p>
      </div>
      {sp.done === "deleted" && <Alert tone="success">{u.deletedDone}</Alert>}
      <Form action="/admin/users" className="flex gap-2">
        {filter && <input type="hidden" name="filter" value={filter} />}
        <label className="sr-only" htmlFor="user-q">{u.search}</label>
        <input id="user-q" name="q" type="search" defaultValue={q} placeholder={u.search} maxLength={60} className="min-h-12 w-full rounded-xl border border-line bg-white px-4 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30" />
        <button className="min-h-12 shrink-0 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-hover">{u.searchButton}</button>
      </Form>
      <ul className="flex flex-wrap gap-2">
        <li><Link href={href(null)} className={chip(!filter)}>{u.filters.all}</Link></li>
        {USER_FILTERS.map((f) => (
          <li key={f}><Link href={href(f)} className={chip(filter === f)}>{u.filters[f]}</Link></li>
        ))}
      </ul>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-ink-muted">{u.empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/users/${p.id}`} className="block rounded-2xl border border-line bg-white p-4 hover:border-brand">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold">{p.full_name}</p>
                    <p dir="ltr" className="truncate text-end text-sm text-ink-muted sm:text-start">{p.email}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {countryName(p.country)} · {u.joined}: {date.format(new Date(p.created_at))}
                      {!p.confirmed && ` · ${u.notConfirmed}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {p.deletion_requested_at && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">{u.deletionRequested}</span>}
                    {p.suspended_at && <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-900">{u.suspended}</span>}
                    {p.is_admin && <span className="rounded-full bg-night px-3 py-1 text-xs font-bold text-white">{m.roleAdmin}</span>}
                    {p.is_seller && <span className="rounded-full bg-lime px-3 py-1 text-xs font-bold text-ink">{m.roleSeller}</span>}
                    {p.is_buyer && <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold text-brand">{m.roleBuyer}</span>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > items.length && <p className="text-xs text-ink-muted">{u.listLimit}</p>}
    </div>
  );
}
