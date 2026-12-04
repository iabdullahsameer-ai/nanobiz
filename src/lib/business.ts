import { z } from "zod";

export const CATEGORIES = [
  "cafe_restaurant", "pharmacy", "grocery", "clothing", "electronics", "salon_gym",
  "education", "clinic_lab", "services_company", "factory_workshop", "online_tech", "other",
] as const;

export const GOVERNORATES = [
  "cairo", "giza", "alexandria", "qalyubia", "sharqia", "dakahlia", "beheira", "kafr_el_sheikh",
  "gharbia", "monufia", "damietta", "port_said", "ismailia", "suez", "north_sinai", "south_sinai",
  "red_sea", "matrouh", "faiyum", "beni_suef", "minya", "asyut", "sohag", "qena", "luxor", "aswan", "new_valley",
] as const;

export type BusinessStatus = "draft" | "pending_review" | "approved" | "rejected";
export const STATUSES: BusinessStatus[] = ["draft", "pending_review", "approved", "rejected"];

/** Nano's price rating, chosen by the admin when approving. */
export const RATINGS = ["bargain", "fair", "overpriced", "undervalued"] as const;
export type Rating = (typeof RATINGS)[number];
export const MAX_BUSINESSES = 5;

export const FILE_RULES = {
  commercial_register: { bucket: "business-docs", min: 1, max: 3, maxBytes: 10 * 1024 * 1024, mimes: ["application/pdf", "image/jpeg", "image/png"] },
  tax_card: { bucket: "business-docs", min: 1, max: 3, maxBytes: 10 * 1024 * 1024, mimes: ["application/pdf", "image/jpeg", "image/png"] },
  financials: { bucket: "business-docs", min: 1, max: 6, maxBytes: 10 * 1024 * 1024, mimes: ["application/pdf", "image/jpeg", "image/png"] },
  photo: { bucket: "business-photos", min: 3, max: 15, maxBytes: 2 * 1024 * 1024, mimes: ["image/jpeg", "image/png", "image/webp"] },
} as const;
export type FileKind = keyof typeof FILE_RULES;
export const FILE_KINDS = Object.keys(FILE_RULES) as FileKind[];

/** Accepts Arabic/Persian digits, commas and spaces: "١٬٢٠٠٬٠٠٠" -> 1200000 */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[,\s٬،]/g, "")
    .replace(/٫/g, ".")
    .trim();
  if (s === "" || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

// ───────── draft payload (everything optional; types and ranges enforced) ─────────
const text = (max: number) => z.string().trim().max(max).transform((s) => (s === "" ? null : s)).nullable().optional();
const int = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : toNumber(v)), z.number().int().min(min).max(max).nullable()).optional();
const httpsUrl = z.string().trim().max(500).refine((u) => {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}, "badUrl");

export const draftSchema = z.object({
  title: text(120).refine((v) => v == null || v.length >= 3, "titleShort"),
  category: z.enum(CATEGORIES).nullable().optional(),
  description: text(5000),
  governorate: z.enum(GOVERNORATES).nullable().optional(),
  area: text(120),
  address: text(300),
  map_url: z.union([httpsUrl, z.literal("")]).transform((s) => (s === "" ? null : s)).nullable().optional(),
  founded_year: int(1900, 2100),
  employees: int(0, 100000),
  asking_price_egp: int(1, 1_000_000_000_000),
  sale_type: z.enum(["full", "partial"]).nullable().optional(),
  sale_percentage: z.preprocess((v) => (v === "" || v == null ? null : toNumber(v)), z.number().gt(0).lt(100).nullable()).optional(),
  sale_reason: text(2000),
  premises_type: z.enum(["rented", "owned", "none"]).nullable().optional(),
  monthly_rent_egp: int(0, 100_000_000_000),
  lease_months_remaining: int(0, 1200),
  transferred_debts_egp: int(0, 1_000_000_000_000),
  owner_operated: z.boolean().nullable().optional(),
  manager_salary_egp: int(0, 10_000_000_000),
  social_links: z.array(httpsUrl).max(10).default([]),
  details_visible_to: z.enum(["buyers", "admin"]).default("admin"),
  financials: z
    .array(
      z.object({
        year: int(1990, 2100),
        revenue_egp: int(0, 1_000_000_000_000),
        expenses_egp: int(0, 1_000_000_000_000),
        net_profit_egp: int(-1_000_000_000_000, 1_000_000_000_000),
      }),
    )
    .max(5)
    .default([]),
  assets: z
    .array(z.object({ name: text(120), description: text(500), estimated_value_egp: int(0, 1_000_000_000_000) }))
    .max(50)
    .default([]),
});
export type Draft = z.infer<typeof draftSchema>;

// ───────── what is still missing before submitting ─────────
export type MissingKey =
  | "title" | "category" | "description" | "governorate" | "area" | "location" | "founded_year" | "too_young"
  | "employees" | "asking_price" | "sale_type" | "sale_percentage" | "sale_reason" | "premises_type"
  | "rent" | "lease" | "debts" | "owner_operated" | "manager_salary" | "financial_years"
  | "file_commercial_register" | "file_tax_card" | "file_financials" | "file_photo";

export type FileCounts = Record<FileKind, number>;

export function missingItems(d: Partial<Draft>, files: FileCounts, now = new Date()): MissingKey[] {
  const m: MissingKey[] = [];
  const year = now.getFullYear();
  const need = (cond: boolean, key: MissingKey) => {
    if (cond) m.push(key);
  };
  need(!d.title, "title");
  need(!d.category, "category");
  need(!d.description, "description");
  need(!d.governorate, "governorate");
  need(!d.area, "area");
  need(!d.address && !d.map_url, "location");
  need(d.founded_year == null, "founded_year");
  need(d.founded_year != null && d.founded_year > year - 2, "too_young");
  need(d.employees == null, "employees");
  need(d.asking_price_egp == null, "asking_price");
  need(!d.sale_type, "sale_type");
  need(d.sale_type === "partial" && d.sale_percentage == null, "sale_percentage");
  need(!d.sale_reason, "sale_reason");
  need(!d.premises_type, "premises_type");
  need(d.premises_type === "rented" && d.monthly_rent_egp == null, "rent");
  need(d.premises_type === "rented" && d.lease_months_remaining == null, "lease");
  need(d.transferred_debts_egp == null, "debts");
  need(d.owner_operated == null, "owner_operated");
  need(d.owner_operated === true && d.manager_salary_egp == null, "manager_salary");

  const complete = (d.financials ?? []).filter(
    (f) => f.year != null && f.revenue_egp != null && f.expenses_egp != null && f.net_profit_egp != null && f.year <= year && f.year >= year - 3,
  );
  const years = new Set(complete.map((f) => f.year as number));
  const latest = Math.max(...years, 0);
  need(!(years.size >= 2 && years.has(latest - 1)), "financial_years");

  need(files.commercial_register < 1, "file_commercial_register");
  need(files.tax_card < 1, "file_tax_card");
  need(files.financials < 1, "file_financials");
  need(files.photo < 3, "file_photo");
  return m;
}

const percentFormat = new Intl.NumberFormat("ar-EG", { style: "percent", maximumFractionDigits: 1 });
/** 40 → "٤٠٪" (the sign sits where Arabic readers expect it). */
export const percent = (n: number) => percentFormat.format(n / 100);
