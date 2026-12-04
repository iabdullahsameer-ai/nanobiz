import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORIES, GOVERNORATES, RATINGS } from "@/lib/business";
import { AGE_OPTIONS, PAYBACK_OPTIONS, SORTS, NUMBER_SORTS, canSeeNumbers, favoriteIds, filtersToQuery, parseFilters, searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/ListingCard";

const t = getMessages();
export const metadata: Metadata = { title: t.browse.title, description: t.browse.metaDescription };

const inputCls = "block min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

function Select({ name, label, value, options, disabled }: { name: string; label: string; value?: string | number; options: { value: string | number; label: string }[]; disabled?: boolean }) {
  return (
    <div>
      <label htmlFor={`flt-${name}`} className="mb-1 block text-sm font-semibold">{label}</label>
      <select id={`flt-${name}`} name={name} defaultValue={value ?? ""} disabled={disabled} className={`${inputCls} disabled:opacity-50`}>
        <option value="">{t.browse.any}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

export default async function BrowsePage({ searchParams }: PageProps<"/businesses">) {
  const f = parseFilters(await searchParams);
  const user = await getCurrentUser();
  const numbers = canSeeNumbers(user);
  const [{ items, total, page, pages, sort }, favs] = await Promise.all([searchListings(f, numbers), favoriteIds(user)]);
  const b = t.browse;
  const money = new Intl.NumberFormat("ar-EG");

  const activeKeys = (["category", "gov", "min", "max", "sale", "rating", "age", ...(numbers ? (["profit", "payback"] as const) : [])] as const).filter((k) => f[k] != null);
  const anyFilter = activeKeys.length > 0 || !!f.q;
  const isBuyer = !!user?.profile?.is_buyer;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <h1 className="text-3xl font-bold text-night">{b.title}</h1>
        <p className="mt-2 text-ink-muted">{b.lead}</p>
      </div>

      <Form action="/businesses" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="flt-q" className="sr-only">{b.search}</label>
          <input id="flt-q" name="q" type="search" defaultValue={f.q ?? ""} placeholder={b.search} maxLength={60} className={`${inputCls} flex-1`} />
          <div className="flex gap-2">
            <label htmlFor="flt-sort" className="sr-only">{b.sort}</label>
            <select id="flt-sort" name="sort" defaultValue={sort} className={`${inputCls} sm:w-56`}>
              {SORTS.filter((s) => numbers || !NUMBER_SORTS.includes(s)).map((s) => (
                <option key={s} value={s}>{b.sorts[s]}</option>
              ))}
            </select>
            <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-hover">{b.searchButton}</button>
          </div>
        </div>

        <details open={activeKeys.length > 0} className="group rounded-2xl border border-line bg-white">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between px-4 font-semibold text-night">
            {activeKeys.length ? fill(b.filtersActive, { n: activeKeys.length }) : b.filters}
            <span aria-hidden className="text-brand transition group-open:rotate-180">▾</span>
          </summary>
          <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select name="category" label={b.category} value={f.category} options={CATEGORIES.map((c) => ({ value: c, label: t.categories[c] }))} />
            <Select name="gov" label={b.governorate} value={f.gov} options={GOVERNORATES.map((g) => ({ value: g, label: t.governorates[g] }))} />
            <div>
              <label htmlFor="flt-min" className="mb-1 block text-sm font-semibold">{b.priceFrom}</label>
              <input id="flt-min" name="min" inputMode="numeric" dir="ltr" defaultValue={f.min ?? ""} className={`${inputCls} text-left`} />
            </div>
            <div>
              <label htmlFor="flt-max" className="mb-1 block text-sm font-semibold">{b.priceTo}</label>
              <input id="flt-max" name="max" inputMode="numeric" dir="ltr" defaultValue={f.max ?? ""} className={`${inputCls} text-left`} />
            </div>
            <Select name="sale" label={b.saleType} value={f.sale} options={[{ value: "full", label: t.form.saleFull }, { value: "partial", label: t.form.salePartial }]} />
            <Select name="rating" label={b.rating} value={f.rating} options={RATINGS.map((r) => ({ value: r, label: t.ratings[r] }))} />
            <Select name="age" label={b.age} value={f.age} options={AGE_OPTIONS.map((n) => ({ value: n, label: fill(b.ageOption, { n }) }))} />
            <Select name="payback" label={b.payback} value={numbers ? f.payback : undefined} disabled={!numbers} options={PAYBACK_OPTIONS.map((n) => ({ value: n, label: fill(b.paybackOption, { n }) }))} />
            <div className="sm:col-span-2">
              <label htmlFor="flt-profit" className="mb-1 block text-sm font-semibold">{b.minProfit}</label>
              <input id="flt-profit" name="profit" inputMode="numeric" dir="ltr" disabled={!numbers} defaultValue={numbers ? f.profit ?? "" : ""} className={`${inputCls} text-left disabled:opacity-50`} />
            </div>
            {!numbers && <p className="self-end text-xs text-ink-muted sm:col-span-2">{b.numbersLocked}</p>}
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
              <button type="submit" className="min-h-11 rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-hover">{b.apply}</button>
              {anyFilter && (
                <Link href="/businesses" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">{b.reset}</Link>
              )}
            </div>
          </div>
        </details>
      </Form>

      <p className="text-sm font-semibold text-ink-muted" role="status">{fill(b.count, { n: money.format(total) })}</p>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-ink-muted">{anyFilter ? b.empty : b.emptyAll}</div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ListingCard key={item.id} item={item} favorite={isBuyer ? favs.has(item.id) : undefined} />
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label={b.paginationLabel} className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={`/businesses${filtersToQuery(f, { page: page - 1 })}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
              {b.prev}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-ink-muted">{fill(b.pageOf, { page: money.format(page), pages: money.format(pages) })}</span>
          {page < pages ? (
            <Link href={`/businesses${filtersToQuery(f, { page: page + 1 })}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">
              {b.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
