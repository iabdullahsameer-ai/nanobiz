import type { Rating } from "@/lib/business";

/**
 * The admin's pricing assistant (a suggestion only; the admin decides):
 *   adjusted profit = latest annual net profit − 12 × replacement-manager salary (if the owner runs it)
 *   fair range      = adjusted × 1.5 … adjusted × 3, minus transferred debts
 *   above range → overpriced; inside → fair; below but above asset value → bargain; below asset value → undervalued
 *   partial sale: range and asset value are multiplied by the share on sale.
 *   no suggestion when data is missing or the adjusted profit isn't positive.
 */
export type ValuationInput = {
  asking_price_egp: number | null;
  sale_type: string | null;
  sale_percentage: number | null;
  transferred_debts_egp: number | null;
  owner_operated: boolean | null;
  manager_salary_egp: number | null;
  financials: { year: number; net_profit_egp: number }[];
  assets: { estimated_value_egp: number }[];
};

export type Valuation =
  | { ok: false; reason: "missing_data" | "no_profit" | "debts_exceed" }
  | {
      ok: true;
      rating: Rating;
      year: number;
      netProfit: number;
      managerCost: number;
      adjusted: number;
      debts: number;
      share: number;
      low: number;
      high: number;
      assetsValue: number;
      price: number;
    };

export const MULTIPLE_LOW = 1.5;
export const MULTIPLE_HIGH = 3;

export function suggestRating(b: ValuationInput): Valuation {
  const latest = [...b.financials].sort((x, y) => y.year - x.year)[0];
  if (
    !latest ||
    b.asking_price_egp == null ||
    b.transferred_debts_egp == null ||
    b.owner_operated == null ||
    (b.owner_operated && b.manager_salary_egp == null) ||
    (b.sale_type === "partial" && b.sale_percentage == null)
  ) {
    return { ok: false, reason: "missing_data" };
  }

  const managerCost = b.owner_operated ? (b.manager_salary_egp ?? 0) * 12 : 0;
  const adjusted = latest.net_profit_egp - managerCost;
  if (adjusted <= 0) return { ok: false, reason: "no_profit" };

  const share = b.sale_type === "partial" ? (b.sale_percentage ?? 0) / 100 : 1;
  const debts = b.transferred_debts_egp;
  const low = Math.round((adjusted * MULTIPLE_LOW - debts) * share);
  const high = Math.round((adjusted * MULTIPLE_HIGH - debts) * share);
  if (high <= 0) return { ok: false, reason: "debts_exceed" };

  const assetsValue = Math.round(b.assets.reduce((s, a) => s + a.estimated_value_egp, 0) * share);
  const price = b.asking_price_egp;
  let rating: Rating;
  if (price > high) rating = "overpriced";
  else if (price >= low) rating = "fair";
  else if (price >= assetsValue) rating = "bargain";
  else rating = "undervalued";

  return { ok: true, rating, year: latest.year, netProfit: latest.net_profit_egp, managerCost, adjusted, debts, share, low, high, assetsValue, price };
}
