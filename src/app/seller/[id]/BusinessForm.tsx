"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveApprovedChanges, saveBusinessDraft, submitBusiness, type SaveResult } from "@/app/actions/business";
import { CATEGORIES, GOVERNORATES, missingItems, toNumber, type FileCounts, type MissingKey } from "@/lib/business";
import { Alert } from "@/components/ui";
import type { Messages } from "@/i18n";

type Fin = { year: string; revenue_egp: string; expenses_egp: string; net_profit_egp: string };
type Asset = { name: string; description: string; estimated_value_egp: string };
export type FormValues = {
  title: string; category: string; description: string; governorate: string; area: string; address: string; map_url: string;
  founded_year: string; employees: string; asking_price_egp: string; sale_type: string; sale_percentage: string; sale_reason: string;
  premises_type: string; monthly_rent_egp: string; lease_months_remaining: string; transferred_debts_egp: string;
  owner_operated: boolean | null; manager_salary_egp: string; social_links: string[]; details_visible_to: "buyers" | "admin";
  financials: Fin[]; assets: Asset[];
};

type Props = {
  id: string;
  initial: FormValues;
  counts: FileCounts;
  t: { form: Messages["form"]; categories: Messages["categories"]; governorates: Messages["governorates"]; loading: string };
  files: ReactNode;
  /** "approved": a published business; one save button, and the database decides if it goes back to review */
  mode?: "draft" | "approved";
};

const inputCls = "block min-h-12 w-full rounded-xl border border-line bg-white px-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";
const fmt = new Intl.NumberFormat("ar-EG");

function toPayload(v: FormValues) {
  return {
    ...v,
    owner_operated: v.owner_operated,
    sale_type: v.sale_type || null,
    category: v.category || null,
    governorate: v.governorate || null,
    premises_type: v.premises_type || null,
    social_links: v.social_links.map((s) => s.trim()).filter(Boolean),
  };
}

function toDraftForCheck(v: FormValues) {
  const n = (s: string) => toNumber(s);
  return {
    title: v.title.trim() || null, category: (v.category || null) as never, description: v.description.trim() || null,
    governorate: (v.governorate || null) as never, area: v.area.trim() || null, address: v.address.trim() || null,
    map_url: v.map_url.trim() || null, founded_year: n(v.founded_year), employees: n(v.employees),
    asking_price_egp: n(v.asking_price_egp), sale_type: (v.sale_type || null) as never, sale_percentage: n(v.sale_percentage),
    sale_reason: v.sale_reason.trim() || null, premises_type: (v.premises_type || null) as never,
    monthly_rent_egp: n(v.monthly_rent_egp), lease_months_remaining: n(v.lease_months_remaining),
    transferred_debts_egp: n(v.transferred_debts_egp), owner_operated: v.owner_operated, manager_salary_egp: n(v.manager_salary_egp),
    financials: v.financials.map((f) => ({ year: n(f.year), revenue_egp: n(f.revenue_egp), expenses_egp: n(f.expenses_egp), net_profit_egp: n(f.net_profit_egp) })),
  };
}

export function BusinessForm({ id, initial, counts, t, files, mode = "draft" }: Props) {
  const f = t.form;
  const router = useRouter();
  const [v, setV] = useState<FormValues>(initial);
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof FormValues>(k: K, val: FormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setDirty(true);
  };
  const missing: MissingKey[] = useMemo(() => missingItems(toDraftForCheck(v), counts), [v, counts]);
  const total = 24;
  const err = result?.fieldErrors ?? {};

  function run(kind: "save" | "submit" | "approved") {
    startTransition(async () => {
      const action = kind === "save" ? saveBusinessDraft : kind === "submit" ? submitBusiness : saveApprovedChanges;
      const res = await action(id, toPayload(v));
      setResult(res);
      if (res.ok) setDirty(false);
      if (res.toReview) router.replace(`/seller/${id}?changed=review`);
      else if (res.submitted || (kind === "approved" && res.ok)) router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const field = (key: keyof FormValues, label: string, opts: { type?: string; hint?: string; numeric?: boolean; ltr?: boolean } = {}) => (
    <div>
      <label htmlFor={`f-${key}`} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <input
        id={`f-${key}`}
        type={opts.type ?? "text"}
        inputMode={opts.numeric ? "numeric" : undefined}
        dir={opts.ltr || opts.numeric ? "ltr" : undefined}
        className={`${inputCls} ${opts.ltr || opts.numeric ? "text-left" : ""} ${err[key] ? "border-red-400" : ""}`}
        value={v[key] as string}
        onChange={(e) => set(key, e.target.value as never)}
        aria-invalid={err[key] ? true : undefined}
      />
      {opts.numeric && toNumber(v[key] as string) != null && (
        <p className="mt-1 text-xs text-ink-muted">{fmt.format(toNumber(v[key] as string)!)}</p>
      )}
      {opts.hint && <p className="mt-1 text-xs text-ink-muted">{opts.hint}</p>}
      {err[key] && <p className="mt-1 text-sm text-red-700">{err[key]}</p>}
    </div>
  );

  const radio = (key: keyof FormValues, options: { value: string; label: string }[], label: string) => (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm has-[:checked]:border-brand has-[:checked]:bg-surface">
            <input type="radio" className="accent-brand" checked={String(v[key]) === o.value} onChange={() => set(key, (o.value === "true" ? true : o.value === "false" ? false : o.value) as never)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const section = (title: string, children: ReactNode) => (
    <section className="space-y-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h3 className="text-lg font-bold text-night">{title}</h3>
      {children}
    </section>
  );

  const calcProfit = (fi: Fin) => {
    const r = toNumber(fi.revenue_egp);
    const e = toNumber(fi.expenses_egp);
    return r != null && e != null ? fmt.format(r - e) : null;
  };

  return (
    <div className="space-y-5">
      {/* progress & missing list */}
      <div className="sticky top-0 z-10 -mx-4 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <span>{f.progress.replace("{done}", String(total - missing.length)).replace("{total}", String(total))}</span>
          {dirty && <span className="text-xs font-medium text-ink-muted">{f.unsaved}</span>}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((total - missing.length) / total) * 100}%` }} />
        </div>
        {missing.length > 0 ? (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-brand">{f.missingTitle}</summary>
            <ul className="mt-2 list-disc space-y-0.5 ps-5 text-ink-muted">
              {missing.map((k) => <li key={k}>{f.missing[k]}</li>)}
            </ul>
          </details>
        ) : (
          mode === "draft" && <p className="mt-2 text-sm font-semibold text-night">{f.readyTitle}</p>
        )}
      </div>

      {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}

      {section(f.sectionBasics, (
        <>
          {field("title", f.title, { hint: f.titleHint })}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="f-category" className="mb-1.5 block text-sm font-semibold">{f.category}</label>
              <select id="f-category" className={inputCls} value={v.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">{f.choose}</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="f-governorate" className="mb-1.5 block text-sm font-semibold">{f.governorate}</label>
              <select id="f-governorate" className={inputCls} value={v.governorate} onChange={(e) => set("governorate", e.target.value)}>
                <option value="">{f.choose}</option>
                {GOVERNORATES.map((g) => <option key={g} value={g}>{t.governorates[g]}</option>)}
              </select>
            </div>
          </div>
          {v.category === "pharmacy" && <Alert tone="info">{f.pharmacyWarning}</Alert>}
          <div>
            <label htmlFor="f-description" className="mb-1.5 block text-sm font-semibold">{f.description}</label>
            <textarea id="f-description" rows={5} className={`${inputCls} py-3`} value={v.description} onChange={(e) => set("description", e.target.value)} maxLength={5000} />
            <p className="mt-1 text-xs text-ink-muted">{f.descriptionHint}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("area", f.area)}
            {field("address", f.address)}
          </div>
          {field("map_url", f.mapUrl, { type: "url", ltr: true })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("founded_year", f.foundedYear, { numeric: true })}
            {field("employees", f.employees, { numeric: true })}
          </div>
        </>
      ))}

      {section(f.sectionOffer, (
        <>
          {field("asking_price_egp", f.askingPrice, { numeric: true })}
          {radio("sale_type", [{ value: "full", label: f.saleFull }, { value: "partial", label: f.salePartial }], f.saleType)}
          {v.sale_type === "partial" && field("sale_percentage", f.salePercentage, { numeric: true })}
          <div>
            <label htmlFor="f-sale_reason" className="mb-1.5 block text-sm font-semibold">{f.saleReason}</label>
            <textarea id="f-sale_reason" rows={3} className={`${inputCls} py-3`} value={v.sale_reason} onChange={(e) => set("sale_reason", e.target.value)} maxLength={2000} />
            <p className="mt-1 text-xs text-ink-muted">{f.saleReasonHint}</p>
          </div>
        </>
      ))}

      {section(f.sectionNumbers, (
        <>
          <p className="text-sm font-semibold">{f.financialsTitle}</p>
          <div className="space-y-3">
            {v.financials.map((fi, i) => (
              <div key={i} className="grid grid-cols-2 gap-3 rounded-xl bg-surface p-3 sm:grid-cols-5">
                {(["year", "revenue_egp", "expenses_egp", "net_profit_egp"] as const).map((k) => (
                  <div key={k}>
                    <label className="mb-1 block text-xs font-semibold">{{ year: f.year, revenue_egp: f.revenue, expenses_egp: f.expenses, net_profit_egp: f.netProfit }[k]}</label>
                    <input
                      inputMode="numeric"
                      dir="ltr"
                      className={`${inputCls} min-h-11 text-left`}
                      value={fi[k]}
                      onChange={(e) => set("financials", v.financials.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                    />
                    {k === "net_profit_egp" && calcProfit(fi) && <p className="mt-1 text-[11px] text-ink-muted">{f.netProfitHint.replace("{value}", calcProfit(fi)!)}</p>}
                  </div>
                ))}
                <div className="flex items-end">
                  <button type="button" className="min-h-11 text-sm font-semibold text-red-700" onClick={() => set("financials", v.financials.filter((_, j) => j !== i))}>{f.remove}</button>
                </div>
              </div>
            ))}
            {v.financials.length < 5 && (
              <button type="button" className="text-sm font-semibold text-brand" onClick={() => set("financials", [...v.financials, { year: "", revenue_egp: "", expenses_egp: "", net_profit_egp: "" }])}>
                + {f.addYear}
              </button>
            )}
          </div>

          {radio("premises_type", [{ value: "rented", label: f.premisesRented }, { value: "owned", label: f.premisesOwned }, { value: "none", label: f.premisesNone }], f.premises)}
          {v.premises_type === "rented" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {field("monthly_rent_egp", f.monthlyRent, { numeric: true })}
                {field("lease_months_remaining", f.leaseMonths, { numeric: true })}
              </div>
              <Alert tone="info">{f.leaseWarning}</Alert>
            </>
          )}
          {field("transferred_debts_egp", f.debts, { numeric: true })}
          {radio("owner_operated", [{ value: "true", label: f.yes }, { value: "false", label: f.no }], f.ownerOperated)}
          {v.owner_operated === true && field("manager_salary_egp", f.managerSalary, { numeric: true, hint: f.managerSalaryHint })}
        </>
      ))}

      {section(f.sectionAssets, (
        <>
          {v.assets.length === 0 && <p className="text-sm text-ink-muted">{f.noAssets}</p>}
          {v.assets.map((a, i) => (
            <div key={i} className="grid gap-3 rounded-xl bg-surface p-3 sm:grid-cols-[1fr_1.5fr_1fr_auto]">
              {(["name", "description", "estimated_value_egp"] as const).map((k) => (
                <div key={k}>
                  <label className="mb-1 block text-xs font-semibold">{{ name: f.assetName, description: f.assetDescription, estimated_value_egp: f.assetValue }[k]}</label>
                  <input
                    inputMode={k === "estimated_value_egp" ? "numeric" : undefined}
                    dir={k === "estimated_value_egp" ? "ltr" : undefined}
                    className={`${inputCls} min-h-11 ${k === "estimated_value_egp" ? "text-left" : ""}`}
                    value={a[k]}
                    onChange={(e) => set("assets", v.assets.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                  />
                </div>
              ))}
              <div className="flex items-end">
                <button type="button" className="min-h-11 text-sm font-semibold text-red-700" onClick={() => set("assets", v.assets.filter((_, j) => j !== i))}>{f.remove}</button>
              </div>
            </div>
          ))}
          {v.assets.length < 50 && (
            <button type="button" className="text-sm font-semibold text-brand" onClick={() => set("assets", [...v.assets, { name: "", description: "", estimated_value_egp: "" }])}>
              + {f.addAsset}
            </button>
          )}
        </>
      ))}

      {section(f.sectionLinks, (
        <>
          <p className="text-sm font-semibold">{f.socialLinks}</p>
          {v.social_links.map((s, i) => (
            <div key={i} className="flex gap-2">
              <input type="url" dir="ltr" className={`${inputCls} text-left ${err[`social_links.${i}`] ? "border-red-400" : ""}`} value={s} placeholder="https://" onChange={(e) => set("social_links", v.social_links.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="shrink-0 px-2 text-sm font-semibold text-red-700" onClick={() => set("social_links", v.social_links.filter((_, j) => j !== i))}>{f.remove}</button>
            </div>
          ))}
          {v.social_links.length < 10 && (
            <button type="button" className="text-sm font-semibold text-brand" onClick={() => set("social_links", [...v.social_links, ""])}>+ {f.addLink}</button>
          )}
          {radio("details_visible_to", [{ value: "buyers", label: f.visibilityBuyers }, { value: "admin", label: f.visibilityAdmin }], f.visibility)}
          <p className="text-xs text-ink-muted">{f.visibilityHint}</p>
        </>
      ))}

      {section(f.sectionFiles, files)}

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:flex-row sm:rounded-2xl sm:border">
        {mode === "approved" ? (
          <button type="button" disabled={pending || missing.length > 0 || !dirty} onClick={() => run("approved")} className="min-h-12 flex-1 rounded-xl bg-brand px-5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {pending ? t.loading : f.saveChanges}
          </button>
        ) : (
          <>
            <button type="button" disabled={pending} onClick={() => run("save")} className="min-h-12 flex-1 rounded-xl border border-brand bg-white px-5 font-semibold text-brand disabled:opacity-60">
              {pending ? t.loading : f.saveDraft}
            </button>
            <button type="button" disabled={pending || missing.length > 0} onClick={() => run("submit")} className="min-h-12 flex-1 rounded-xl bg-brand px-5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {pending ? t.loading : f.submit}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
