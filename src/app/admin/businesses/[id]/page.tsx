import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { getBusinessForReview, requireAdmin } from "@/lib/admin";
import { FILE_KINDS, RATINGS, percent, type Rating } from "@/lib/business";
import { countryName } from "@/lib/countries";
import { suggestRating } from "@/lib/valuation";
import { approveBusiness, rejectBusiness, updateRating } from "@/app/actions/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { RatingBadge } from "@/components/RatingBadge";
import { Alert, SubmitButton } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { EmailTable } from "../../EmailTable";
import { RequestList } from "../../RequestList";
import { adminListRequests } from "@/lib/requests";

const t = getMessages();
export const metadata: Metadata = { title: t.admin.navReview, robots: { index: false } };

const money = new Intl.NumberFormat("ar-EG");
const date = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
const inputCls = "block w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold text-night">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-ink-muted">{k}</dt>
          <dd className="mt-0.5 font-medium whitespace-pre-wrap">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function RatingFields({ name, defaultRating, defaultReason }: { name: string; defaultRating: Rating | null; defaultReason: string }) {
  const r = t.admin.review;
  return (
    <>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{r.rating}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {RATINGS.map((k) => (
            <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm has-[:checked]:border-brand has-[:checked]:bg-lime/40">
              <input type="radio" name="rating" value={k} required defaultChecked={defaultRating === k} className="accent-brand" />
              {t.ratings[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${name}-reason`} className="mb-1.5 block text-sm font-semibold">{r.ratingReason}</label>
        <textarea id={`${name}-reason`} name="reason" rows={2} required minLength={5} maxLength={300} defaultValue={defaultReason} className={inputCls} />
        <p className="mt-1 text-xs text-ink-muted">{r.ratingReasonHint}</p>
      </div>
    </>
  );
}

function RejectForm({ id, title, label, hint, confirm }: { id: string; title: string; label: string; hint?: string; confirm?: string }) {
  const r = t.admin.review;
  return (
    <form action={rejectBusiness} className="space-y-3 rounded-xl border border-red-200 p-4">
      <h3 className="font-bold text-red-900">{title}</h3>
      {hint && <p className="text-sm text-ink-muted">{hint}</p>}
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor="reject-reason" className="mb-1.5 block text-sm font-semibold">{r.rejectReason}</label>
        <textarea id="reject-reason" name="reason" rows={3} required minLength={10} maxLength={1000} className={inputCls} />
        <p className="mt-1 text-xs text-ink-muted">{r.rejectHint}</p>
      </div>
      {confirm ? (
        <ConfirmSubmit message={confirm} className="inline-flex min-h-12 items-center rounded-xl bg-red-700 px-6 font-semibold text-white hover:bg-red-800">
          {label}
        </ConfirmSubmit>
      ) : (
        <SubmitButton pendingLabel={t.common.loading} className="bg-red-700 hover:bg-red-800 sm:w-auto">{label}</SubmitButton>
      )}
    </form>
  );
}

export default async function ReviewBusinessPage({ params, searchParams }: PageProps<"/admin/businesses/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/businesses/${id}`);
  const sp = await searchParams;
  const data = await getBusinessForReview(id);
  if (!data) notFound();

  const { business: b, financials, assets, files, owner, emails } = data;
  const requests = await adminListRequests({ businessIds: [b.id] });
  const r = t.admin.review;
  const egp = (n: number | null) => (n == null ? r.none : `${money.format(n)} ${t.admin.egp}`);
  const yesNo = (v: boolean | null) => (v == null ? r.none : v ? t.form.yes : t.form.no);
  const suggestion = suggestRating({ ...b, financials, assets });
  const assetsTotal = assets.reduce((s, a) => s + a.estimated_value_egp, 0);
  const done = typeof sp.done === "string" ? (r.done as Record<string, string>)[sp.done] : undefined;
  const error = typeof sp.error === "string" ? (r.errors as Record<string, string>)[sp.error] ?? r.errors.generic : undefined;

  return (
    <div className="space-y-5">
      <Link href="/admin/review" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {r.back}</Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-night sm:text-3xl">{b.title ?? t.seller.untitled}</h1>
        <div className="flex flex-wrap gap-2">
          {b.status === "approved" && b.rating && <RatingBadge label={t.ratings[b.rating]} />}
          <StatusBadge status={b.status} label={t.status[b.status]} />
        </div>
      </div>

      {done && <Alert tone="success">{done}</Alert>}
      {sp.mail === "failed" && <Alert tone="error">{r.mailFailed}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <Card title={r.ownerTitle}>
          <Facts
            rows={[
              [t.account.fullName, owner.full_name || r.none],
              [r.email, <span key="e" dir="ltr">{owner.email || r.none}</span>],
              [r.phone, owner.phone ? <span key="p" dir="ltr">{owner.phone}</span> : r.noPhone],
              [r.country, owner.country ? countryName(owner.country) : r.none],
              [r.submitted, b.submitted_at ? date.format(new Date(b.submitted_at)) : r.none],
              [r.reviewed, b.reviewed_at ? date.format(new Date(b.reviewed_at)) : r.none],
            ]}
          />
        </Card>

        <Card title={r.assistantTitle}>
          <p className="mb-4 text-xs leading-relaxed text-ink-muted">{r.assistantFormula}</p>
          {suggestion.ok ? (
            <>
              <div className="mb-4 flex items-center gap-3">
                <span className="text-sm font-semibold">{r.assistantSuggests}:</span>
                <RatingBadge label={t.ratings[suggestion.rating]} large />
              </div>
              <Facts
                rows={[
                  [r.netProfit.replace("{year}", String(suggestion.year)), egp(suggestion.netProfit)],
                  [r.managerCost, egp(suggestion.managerCost)],
                  [r.adjusted, egp(suggestion.adjusted)],
                  [r.debts, egp(suggestion.debts)],
                  ...(suggestion.share < 1 ? [[r.share, percent(suggestion.share * 100)] as [string, ReactNode]] : []),
                  [r.range, `${egp(suggestion.low)} – ${egp(suggestion.high)}`],
                  [r.assetsValue, egp(suggestion.assetsValue)],
                  [r.askingPrice, <strong key="p">{egp(suggestion.price)}</strong>],
                ]}
              />
            </>
          ) : (
            <p className="text-sm">{r.noSuggestion[suggestion.reason]}</p>
          )}
        </Card>
      </div>

      <Card title={r.decisionTitle}>
        {b.status === "pending_review" ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <form action={approveBusiness} className="space-y-4 rounded-xl border border-lime p-4">
              <h3 className="font-bold">{r.approveTitle}</h3>
              <input type="hidden" name="id" value={b.id} />
              {/* re-reviews start from today's numbers; the old reason is kept only if the rating still matches */}
              <RatingFields
                name="approve"
                defaultRating={suggestion.ok ? suggestion.rating : b.rating}
                defaultReason={(suggestion.ok ? suggestion.rating : b.rating) === b.rating ? (b.rating_reason ?? "") : ""}
              />
              <SubmitButton pendingLabel={t.common.loading} className="sm:w-auto">{r.approve}</SubmitButton>
            </form>
            <RejectForm id={b.id} title={r.rejectTitle} label={r.reject} />
          </div>
        ) : b.status === "approved" ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <form action={updateRating} className="space-y-4 rounded-xl border border-lime p-4">
              <h3 className="font-bold">{r.editRatingTitle}</h3>
              <input type="hidden" name="id" value={b.id} />
              <RatingFields name="rating" defaultRating={b.rating} defaultReason={b.rating_reason ?? ""} />
              <SubmitButton pendingLabel={t.common.loading} className="sm:w-auto">{r.saveRating}</SubmitButton>
            </form>
            <RejectForm id={b.id} title={r.unpublishTitle} label={r.unpublish} hint={r.unpublishHint} confirm={r.unpublishHint} />
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p>{r.notReviewable.replace("{status}", t.status[b.status])}</p>
            {b.rejection_reason && (
              <p className="rounded-xl bg-red-50 p-3 text-red-900">
                <span className="font-semibold">{r.lastRejection}: </span>
                {b.rejection_reason}
              </p>
            )}
          </div>
        )}
        {b.status === "approved" && b.rating_reason && (
          <p className="mt-4 text-sm text-ink-muted">
            {r.currentRating}: <strong className="text-ink">{b.rating && t.ratings[b.rating]}</strong> · {b.rating_reason}
          </p>
        )}
      </Card>

      <Card title={r.sectionBasics}>
        <Facts
          rows={[
            [t.form.category, b.category ? t.categories[b.category as keyof typeof t.categories] : r.none],
            [t.form.governorate, b.governorate ? t.governorates[b.governorate as keyof typeof t.governorates] : r.none],
            [t.form.area, b.area ?? r.none],
            [t.form.address, b.address ?? r.none],
            [
              t.form.mapUrl,
              b.map_url ? (
                <a key="m" href={b.map_url} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="break-all text-brand underline">
                  {b.map_url}
                </a>
              ) : (
                r.none
              ),
            ],
            [t.form.foundedYear, b.founded_year ?? r.none],
            [t.form.employees, b.employees != null ? money.format(b.employees) : r.none],
          ]}
        />
        <div className="mt-4 text-sm">
          <p className="text-ink-muted">{t.form.description}</p>
          <p className="mt-1 whitespace-pre-wrap">{b.description ?? r.none}</p>
        </div>
      </Card>

      <Card title={r.sectionOffer}>
        <Facts
          rows={[
            [t.form.askingPrice, egp(b.asking_price_egp)],
            [t.form.saleType, b.sale_type === "partial" ? `${t.form.salePartial} (${percent(b.sale_percentage ?? 0)})` : b.sale_type === "full" ? t.form.saleFull : r.none],
            [t.form.saleReason, b.sale_reason ?? r.none],
          ]}
        />
      </Card>

      <Card title={r.sectionNumbers}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th className="py-2 text-start font-medium">{t.form.year}</th>
                <th className="py-2 text-start font-medium">{t.form.revenue}</th>
                <th className="py-2 text-start font-medium">{t.form.expenses}</th>
                <th className="py-2 text-start font-medium">{t.form.netProfit}</th>
              </tr>
            </thead>
            <tbody>
              {financials.map((f) => (
                <tr key={f.year} className="border-b border-line/60">
                  <td className="py-2 font-semibold">{f.year}</td>
                  <td className="py-2">{money.format(f.revenue_egp)}</td>
                  <td className="py-2">{money.format(f.expenses_egp)}</td>
                  <td className={`py-2 font-semibold ${f.net_profit_egp < 0 ? "text-red-700" : ""}`}>
                    {money.format(f.net_profit_egp)}
                    {f.revenue_egp - f.expenses_egp !== f.net_profit_egp && (
                      <span className="ms-2 text-xs font-normal text-ink-muted">({t.form.netProfitHint.replace("{value}", money.format(f.revenue_egp - f.expenses_egp))})</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5">
          <Facts
            rows={[
              [t.form.premises, b.premises_type ? { rented: t.form.premisesRented, owned: t.form.premisesOwned, none: t.form.premisesNone }[b.premises_type] : r.none],
              ...(b.premises_type === "rented"
                ? ([
                    [t.form.monthlyRent, egp(b.monthly_rent_egp)],
                    [t.form.leaseMonths, b.lease_months_remaining != null ? `${money.format(b.lease_months_remaining)} ${r.monthsUnit}` : r.none],
                  ] as [string, ReactNode][])
                : []),
              [t.form.debts, egp(b.transferred_debts_egp)],
              [t.form.ownerOperated, yesNo(b.owner_operated)],
              ...(b.owner_operated ? ([[t.form.managerSalary, egp(b.manager_salary_egp)]] as [string, ReactNode][]) : []),
            ]}
          />
        </div>
      </Card>

      <Card title={r.sectionAssets}>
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
              <span>{r.assetsTotal}</span>
              <span>{egp(assetsTotal)}</span>
            </li>
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{r.noAssets}</p>
        )}
      </Card>

      <Card title={r.sectionLinks}>
        {b.social_links.length ? (
          <ul className="space-y-1 text-sm">
            {b.social_links.map((l) => (
              <li key={l}>
                <a href={l} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="break-all text-brand underline">
                  {l}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{r.noLinks}</p>
        )}
        <p className="mt-3 text-sm">
          {r.visibleTo}: <strong>{b.details_visible_to === "buyers" ? t.form.visibilityBuyers : t.form.visibilityAdmin}</strong>
        </p>
      </Card>

      <Card title={r.sectionFiles}>
        <p className="mb-4 text-xs text-ink-muted">{r.filesNote}</p>
        <div className="space-y-4">
          {FILE_KINDS.map((k) => {
            const list = files.filter((f) => f.kind === k);
            return (
              <div key={k}>
                <h3 className="mb-2 text-sm font-semibold">
                  {t.form.files[k]} ({money.format(list.length)})
                </h3>
                {k === "photo" ? (
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {list.map((f) => (
                      <li key={f.id}>
                        <a href={f.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-line">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.url} alt={f.original_name ?? ""} className="aspect-square w-full object-cover" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-2">
                    {list.map((f) => (
                      <li key={f.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                        <span dir="auto" className="truncate">{f.original_name}</span>
                        {f.url && (
                          <a href={f.url} target="_blank" rel="noopener noreferrer" className="shrink-0 font-semibold text-brand underline-offset-4 hover:underline">
                            {r.openFile}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title={t.admin.navRequests}>
        <RequestList items={requests} empty={t.admin.requests.empty} />
      </Card>

      <Card title={r.sectionEmails}>
        <EmailTable rows={emails} returnTo={`/admin/businesses/${b.id}`} />
      </Card>
    </div>
  );
}
