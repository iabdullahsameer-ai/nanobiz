import type { Listing, ListingNumbers } from "@/lib/listings";

/**
 * Points a buyer should check, each backed by a number from the listing.
 * Text lives in the translation file; this returns keys + values to fill in.
 */
export type Risk = { key: RiskKey; vars?: Record<string, number> };
export type RiskKey =
  | "pharmacy"
  | "rented"
  | "shortLease"
  | "partial"
  | "ownerOperated"
  | "debts"
  | "profitDown"
  | "lossAfterManager"
  | "longPayback";

export function listingRisks(
  l: Listing,
  n: ListingNumbers | null,
  financials: { year: number; net_profit_egp: number }[],
): Risk[] {
  const out: Risk[] = [];
  if (l.category === "pharmacy") out.push({ key: "pharmacy" });
  if (l.premises_type === "rented") {
    if (n?.lease_months_remaining != null && n.lease_months_remaining < 24) out.push({ key: "shortLease", vars: { months: n.lease_months_remaining } });
    else out.push({ key: "rented" });
  }
  if (l.sale_type === "partial" && l.sale_percentage != null) out.push({ key: "partial", vars: { pct: l.sale_percentage } });
  if (!n) return out;

  if (n.owner_operated && n.manager_salary_egp != null) out.push({ key: "ownerOperated", vars: { salary: n.manager_salary_egp } });
  if (n.transferred_debts_egp > 0) out.push({ key: "debts", vars: { debts: n.transferred_debts_egp } });

  const [latest, previous] = [...financials].sort((a, b) => b.year - a.year);
  if (latest && previous && previous.net_profit_egp > 0 && latest.net_profit_egp < previous.net_profit_egp) {
    const pct = Math.round(((previous.net_profit_egp - latest.net_profit_egp) / previous.net_profit_egp) * 100);
    out.push({ key: "profitDown", vars: { pct, from: previous.year, to: latest.year } });
  }
  if (n.adjusted_profit_egp != null && n.adjusted_profit_egp <= 0) out.push({ key: "lossAfterManager", vars: { adjusted: n.adjusted_profit_egp } });
  if (n.payback_years != null && n.payback_years > 5) out.push({ key: "longPayback", vars: { years: n.payback_years } });
  return out;
}
