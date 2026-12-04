import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { canSeeNumbers, getListing } from "@/lib/listings";
import { listingRisks } from "@/lib/risks";
import { percent } from "@/lib/business";
import { UUID_RE } from "@/lib/seller";
import { createClient } from "@/lib/supabase/server";
import { RatingBadge } from "@/components/RatingBadge";
import { ReviewedBadge } from "@/components/ReviewedBadge";
import { FavoriteButton } from "@/components/FavoriteButton";
import { openRequestFor } from "@/lib/requests";
import { RequestForm } from "./RequestForm";

const t = getMessages();
const money = new Intl.NumberFormat("ar-EG");
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

export async function generateMetadata({ params }: PageProps<"/businesses/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RE.test(id)) return { title: t.notFound.title };
  const supabase = await createClient();
  const { data } = await supabase.from("listings").select("title, description").eq("id", id).maybeSingle();
  if (!data) return { title: t.notFound.title };
  return { title: data.title, description: String(data.description ?? "").slice(0, 160) };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold text-night">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-1 font-bold">{value}</dd>
    </div>
  );
}

export default async function ListingPage({ params }: PageProps<"/businesses/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  // anything not approved (draft, under review, rejected, unknown id) is a 404, even by direct link
  const data = await getListing(id, user);
  if (!data) notFound();

  const { listing: l, photos, numbers: n, financials, assets, contacts, isFavorite } = data;
  const L = t.listing;
  const egp = (v: number) => `${money.format(v)} ${t.browse.egp}`;
  const showNumbers = canSeeNumbers(user) && !!n;
  const risks = listingRisks(l, showNumbers ? n : null, financials);
  const isBuyer = !!user?.profile?.is_buyer;
  const R = t.requests;
  // RLS lets an owner read their own row, so this only finds the business for its owner
  const isOwner = user?.profile?.is_seller
    ? !!(await (await createClient()).from("businesses").select("id").eq("id", l.id).eq("owner_id", user.id).maybeSingle()).data
    : false;
  const openRequest = isBuyer && !isOwner && user ? await openRequestFor(l.id, user) : null;
  const dateFmt = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });
  const longDate = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Cairo" });
  const age = new Date().getFullYear() - l.founded_year;
  const assetsTotal = assets.reduce((s, a) => s + a.estimated_value_egp, 0);
  const riskVars = (vars?: Record<string, number>) =>
    Object.fromEntries(Object.entries(vars ?? {}).map(([k, v]) => [k, k === "from" || k === "to" ? String(v) : k === "pct" ? percent(v) : money.format(v)]));

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/businesses" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {L.back}</Link>

      {/* photos */}
      {photos.length > 0 && (
        <section aria-label={L.photos} className="-mx-4 sm:mx-0">
          <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {photos.map((src, i) => (
              <li key={src} className={`w-[85%] shrink-0 snap-center sm:w-auto ${i === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`}>
                <a href={src} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={fill(L.photoN, { n: i + 1 })} loading={i === 0 ? "eager" : "lazy"} className="aspect-[4/3] h-full w-full object-cover" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-night sm:text-3xl">{l.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {t.categories[l.category as keyof typeof t.categories]} · {t.governorates[l.governorate as keyof typeof t.governorates]} · {l.area}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isBuyer && !isOwner && !openRequest && (
            <a href="#request" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">{R.formTitle}</a>
          )}
          {isBuyer && (
            <FavoriteButton businessId={l.id} initial={isFavorite} large labels={{ add: t.favorites.add, remove: t.favorites.remove, limit: t.favorites.limit, failed: t.favorites.failed }} />
          )}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <p className="text-sm text-ink-muted">{L.askingPrice}</p>
          <p className="mt-1 text-3xl font-bold text-night">{egp(l.asking_price_egp)}</p>
          <p className="mt-1 text-sm font-semibold">{l.sale_type === "partial" ? fill(L.salePartial, { pct: percent(l.sale_percentage ?? 0) }) : L.saleFull}</p>
        </section>
        <section className="rounded-2xl border border-lime bg-white p-5 sm:p-6">
          <h2 className="text-sm text-ink-muted">{L.ratingTitle}</h2>
          <div className="mt-2">
            <RatingBadge label={t.ratings[l.rating]} large />
          </div>
          <p className="mt-3 font-medium">{l.rating_reason}</p>
          <p className="mt-2 text-xs text-ink-muted">{L.ratingNote}</p>
        </section>
      </div>

      <section className="rounded-2xl border border-brand bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <ReviewedBadge label={t.reviewed.badge} large />
          <h2 className="font-bold text-night">{t.reviewed.title}</h2>
        </div>
        <p className="mt-3 leading-relaxed">{fill(t.reviewed.body, { date: longDate.format(new Date(l.approved_at)) })}</p>
        <p className="mt-2 text-xs text-ink-muted">{t.reviewed.note}</p>
      </section>

      <Card title={L.facts}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact label={L.founded} value={`${l.founded_year} · ${fill(L.age, { n: money.format(age) })}`} />
          <Fact label={L.employees} value={money.format(l.employees)} />
          <Fact label={L.premises} value={{ rented: t.form.premisesRented, owned: t.form.premisesOwned, none: t.form.premisesNone }[l.premises_type]} />
          <Fact label={L.category} value={t.categories[l.category as keyof typeof t.categories]} />
        </dl>
        <h3 className="mt-5 text-sm font-semibold">{L.description}</h3>
        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{l.description}</p>
        <h3 className="mt-5 text-sm font-semibold">{L.saleReason}</h3>
        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{l.sale_reason}</p>
      </Card>

      {showNumbers && n ? (
        <>
          <Card title={L.numbersTitle}>
            <dl className="grid gap-3 sm:grid-cols-3">
              {n.latest_net_profit_egp != null && <Fact label={fill(L.latestProfit, { year: n.latest_year ?? "" })} value={egp(n.latest_net_profit_egp)} />}
              {n.adjusted_profit_egp != null && <Fact label={L.adjustedProfit} value={egp(n.adjusted_profit_egp)} />}
              <Fact label={L.payback} value={n.payback_years != null ? fill(L.years, { n: money.format(n.payback_years) }) : L.noPayback} />
            </dl>
            <p className="mt-2 text-xs text-ink-muted">{fill(L.paybackHint, { partial: l.sale_type === "partial" ? L.paybackPartial : "" })}</p>

            <h3 className="mt-5 mb-2 text-sm font-semibold">{L.financialsTitle}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[24rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th className="py-2 text-start font-medium">{L.year}</th>
                    <th className="py-2 text-start font-medium">{L.revenue}</th>
                    <th className="py-2 text-start font-medium">{L.expenses}</th>
                    <th className="py-2 text-start font-medium">{L.netProfit}</th>
                  </tr>
                </thead>
                <tbody>
                  {financials.map((f) => (
                    <tr key={f.year} className="border-b border-line/60">
                      <td className="py-2 font-semibold">{f.year}</td>
                      <td className="py-2">{money.format(f.revenue_egp)}</td>
                      <td className="py-2">{money.format(f.expenses_egp)}</td>
                      <td className={`py-2 font-semibold ${f.net_profit_egp < 0 ? "text-red-700" : ""}`}>{money.format(f.net_profit_egp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="mt-5 grid gap-3 sm:grid-cols-3">
              {l.premises_type === "rented" && n.monthly_rent_egp != null && <Fact label={L.monthlyRent} value={egp(n.monthly_rent_egp)} />}
              {l.premises_type === "rented" && n.lease_months_remaining != null && <Fact label={L.leaseLeft} value={fill(L.months, { n: money.format(n.lease_months_remaining) })} />}
              <Fact label={L.debts} value={egp(n.transferred_debts_egp)} />
              <Fact label={L.ownerOperated} value={n.owner_operated ? L.yes : L.no} />
              {n.owner_operated && n.manager_salary_egp != null && <Fact label={L.managerSalary} value={egp(n.manager_salary_egp)} />}
            </dl>
          </Card>

          <Card title={L.assetsTitle}>
            {assets.length ? (
              <ul className="space-y-2 text-sm">
                {assets.map((a, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2 rounded-xl bg-surface px-4 py-3">
                    <span>
                      <strong>{a.name}</strong>
                      {a.description && <span className="text-ink-muted"> · {a.description}</span>}
                    </span>
                    <span className="font-semibold">{egp(a.estimated_value_egp)}</span>
                  </li>
                ))}
                <li className="flex justify-between px-4 pt-1 font-bold">
                  <span>{L.assetsTotal}</span>
                  <span>{egp(assetsTotal)}</span>
                </li>
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">{L.noAssets}</p>
            )}
          </Card>
        </>
      ) : (
        <section className="rounded-2xl border border-dashed border-brand bg-white p-6">
          <h2 className="text-lg font-bold text-night">{L.lockedTitle}</h2>
          <p className="mt-2 text-ink-muted">{user ? L.lockedSellerBody : L.lockedBody}</p>
          {!user && (
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">{L.signup}</Link>
              <Link href={`/login?next=${encodeURIComponent(`/businesses/${l.id}`)}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
                {L.login}
              </Link>
            </div>
          )}
        </section>
      )}

      {risks.length > 0 && (
        <Card title={L.risksTitle}>
          <ul className="space-y-2">
            {risks.map((r) => (
              <li key={r.key} className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
                <span aria-hidden>⚠</span>
                <span>{fill(L.risks[r.key], riskVars(r.vars))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={L.contactsTitle}>
        {contacts ? (
          <div className="space-y-3 text-sm">
            {contacts.address && (
              <p>
                <span className="text-ink-muted">{L.address}: </span>
                <strong>{contacts.address}</strong>
              </p>
            )}
            {contacts.map_url && (
              <a href={contacts.map_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center rounded-xl border border-brand px-4 font-semibold text-brand hover:bg-surface">
                {L.map}
              </a>
            )}
            {contacts.social_links.length > 0 && (
              <div>
                <p className="text-ink-muted">{L.social}</p>
                <ul className="mt-1 space-y-1">
                  {contacts.social_links.map((s) => (
                    <li key={s}>
                      <a href={s} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="break-all text-brand underline">{s}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">{canSeeNumbers(user) ? L.contactsHidden : L.contactsLocked}</p>
        )}
      </Card>

      {!user?.profile?.is_admin && (
        <section id="request" className="scroll-mt-6 rounded-2xl border-2 border-brand bg-white p-5 sm:p-6">
          {!user ? (
            <>
              <h2 className="text-lg font-bold text-night">{R.loginTitle}</h2>
              <p className="mt-2 text-sm text-ink-muted">{R.loginBody}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">{R.signup}</Link>
                <Link href={`/login?next=${encodeURIComponent(`/businesses/${l.id}#request`)}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
                  {R.login}
                </Link>
              </div>
            </>
          ) : isOwner ? (
            <>
              <p className="text-sm">{R.ownBusiness}</p>
              <Link href="/seller/requests" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">{t.sellerRequests.title}</Link>
            </>
          ) : !isBuyer ? (
            <p className="text-sm">{R.sellerOnly}</p>
          ) : openRequest ? (
            <>
              <p className="text-sm">{fill(R.openExists, { date: dateFmt.format(new Date(openRequest.created_at)), status: R.status[openRequest.status] })}</p>
              <Link href="/requests" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">{R.track}</Link>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold text-night">{R.formTitle}</h2>
              <p className="mt-2 mb-4 text-sm text-ink-muted">{R.formLead}</p>
              <RequestForm businessId={l.id} r={R} loading={t.common.loading} phone={user.profile?.phone ?? ""} email={user.email} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
