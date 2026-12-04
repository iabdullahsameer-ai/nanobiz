import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/lib/auth";
import { CATEGORIES, GOVERNORATES, RATINGS, toNumber, type Rating } from "@/lib/business";
import { UUID_RE } from "@/lib/seller";

export const PAGE_SIZE = 12;
export const PAYBACK_OPTIONS = [2, 3, 5, 7, 10] as const;
export const AGE_OPTIONS = [2, 3, 5, 10] as const;
export const SORTS = ["newest", "price_asc", "price_desc", "payback", "profit"] as const;
export type Sort = (typeof SORTS)[number];
export const NUMBER_SORTS: Sort[] = ["payback", "profit"];

/** Buyers (and admins) see the numbers; visitors and seller-only accounts see basics, price and rating. */
export function canSeeNumbers(user: CurrentUser | null) {
  return !!(user?.profile?.is_buyer || user?.profile?.is_admin);
}

// ───────── filters (all from the URL; anything invalid is ignored) ─────────
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const optEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => one(v) || undefined, z.enum(values).optional()).catch(undefined);
const optInt = (min: number, max: number) =>
  z.preprocess((v) => {
    const n = toNumber(one(v));
    return n == null ? undefined : Math.trunc(n);
  }, z.number().int().min(min).max(max).optional()).catch(undefined);

const filterSchema = z.object({
  q: z
    .preprocess((v) => (typeof one(v) === "string" ? one(v) : undefined), z.string().optional())
    // characters with a meaning in PostgREST filters are dropped
    .transform((s) => s?.replace(/[,()*%\\:."'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || undefined)
    .catch(undefined),
  category: optEnum(CATEGORIES),
  gov: optEnum(GOVERNORATES),
  min: optInt(0, 1_000_000_000_000),
  max: optInt(0, 1_000_000_000_000),
  sale: optEnum(["full", "partial"] as const),
  rating: optEnum(RATINGS),
  profit: optInt(0, 1_000_000_000_000),
  payback: z.preprocess((v) => toNumber(one(v)) ?? undefined, z.number().refine((n) => (PAYBACK_OPTIONS as readonly number[]).includes(n)).optional()).catch(undefined),
  age: z.preprocess((v) => toNumber(one(v)) ?? undefined, z.number().refine((n) => (AGE_OPTIONS as readonly number[]).includes(n)).optional()).catch(undefined),
  sort: optEnum(SORTS),
  page: optInt(1, 10_000),
});
export type Filters = z.infer<typeof filterSchema>;

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  return filterSchema.parse(sp);
}

/** Query string for the same filters with some keys changed (pagination, removing a filter). */
export function filtersToQuery(f: Filters, patch: Partial<Record<keyof Filters, string | number | undefined>> = {}) {
  const p = new URLSearchParams();
  const merged = { ...f, ...patch } as Record<string, unknown>;
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

// ───────── listing rows ─────────
export type Listing = {
  id: string;
  title: string;
  category: string;
  governorate: string;
  area: string;
  description: string;
  founded_year: number;
  employees: number;
  asking_price_egp: number;
  sale_type: "full" | "partial";
  sale_percentage: number | null;
  sale_reason: string;
  premises_type: "rented" | "owned" | "none";
  rating: Rating;
  rating_reason: string;
  approved_at: string;
  cover_path: string | null;
  cover_url?: string;
};

export type ListingNumbers = {
  latest_year: number | null;
  latest_net_profit_egp: number | null;
  adjusted_profit_egp: number | null;
  payback_years: number | null;
  monthly_rent_egp: number | null;
  lease_months_remaining: number | null;
  transferred_debts_egp: number;
  owner_operated: boolean;
  manager_salary_egp: number | null;
  assets_value_egp: number;
};

export type ListingRow = Listing & Partial<ListingNumbers>;

const BASE = "id, title, category, governorate, area, description, founded_year, employees, asking_price_egp, sale_type, sale_percentage, sale_reason, premises_type, rating, rating_reason, approved_at, cover_path";
const NUMBERS = "latest_year, latest_net_profit_egp, adjusted_profit_egp, payback_years, monthly_rent_egp, lease_months_remaining, transferred_debts_egp, owner_operated, manager_salary_egp, assets_value_egp";

async function signPhotos(paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const supabase = await createClient();
  // storage RLS lets anyone sign links to photos of approved businesses only
  const { data } = await supabase.storage.from("business-photos").createSignedUrls(paths, 60 * 60);
  return new Map<string, string>((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

export async function searchListings(f: Filters, numbers: boolean) {
  const supabase = await createClient();
  let q = supabase.from(numbers ? "listings_full" : "listings").select(numbers ? `${BASE}, ${NUMBERS}` : BASE, { count: "exact" });

  if (f.q) q = q.or(`title.ilike.%${f.q}%,description.ilike.%${f.q}%,area.ilike.%${f.q}%`);
  if (f.category) q = q.eq("category", f.category);
  if (f.gov) q = q.eq("governorate", f.gov);
  if (f.min != null) q = q.gte("asking_price_egp", f.min);
  if (f.max != null) q = q.lte("asking_price_egp", f.max);
  if (f.sale) q = q.eq("sale_type", f.sale);
  if (f.rating) q = q.eq("rating", f.rating);
  if (f.age != null) q = q.lte("founded_year", new Date().getFullYear() - f.age);
  if (numbers) {
    if (f.profit != null) q = q.gte("latest_net_profit_egp", f.profit);
    if (f.payback != null) q = q.lte("payback_years", f.payback);
  }

  const sort: Sort = f.sort && (numbers || !NUMBER_SORTS.includes(f.sort)) ? f.sort : "newest";
  if (sort === "price_asc") q = q.order("asking_price_egp", { ascending: true });
  else if (sort === "price_desc") q = q.order("asking_price_egp", { ascending: false });
  else if (sort === "payback") q = q.order("payback_years", { ascending: true, nullsFirst: false });
  else if (sort === "profit") q = q.order("latest_net_profit_egp", { ascending: false, nullsFirst: false });
  q = q.order("approved_at", { ascending: false }).order("id");

  const page = f.page ?? 1;
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await q.range(from, from + PAGE_SIZE - 1).returns<ListingRow[]>();
  // asking for a page past the end returns an error from PostgREST: treat it as empty
  if (error && error.code !== "PGRST103") throw error;

  const items = data ?? [];
  const urls = await signPhotos(items.map((i) => i.cover_path).filter((p): p is string => !!p));
  for (const i of items) if (i.cover_path) i.cover_url = urls.get(i.cover_path) ?? undefined;
  const total = count ?? 0;
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort };
}

export async function favoriteIds(user: CurrentUser | null): Promise<Set<string>> {
  if (!user?.profile?.is_buyer) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("business_id").eq("user_id", user.id);
  return new Set((data ?? []).map((r) => r.business_id as string));
}

/** One approved business, with what this viewer may see. Null for anything not approved. */
export async function getListing(id: string, user: CurrentUser | null) {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const numbers = canSeeNumbers(user);

  const { data: base } = await supabase.from("listings").select(BASE).eq("id", id).maybeSingle<Listing>();
  if (!base) return null;

  const [{ data: photos }, full, fin, assets, contacts, fav] = await Promise.all([
    supabase.from("listing_photos").select("path").eq("business_id", id).order("created_at"),
    numbers ? supabase.from("listings_full").select(NUMBERS).eq("id", id).maybeSingle<ListingNumbers>() : Promise.resolve({ data: null }),
    numbers
      ? supabase.from("listing_financials").select("year, revenue_egp, expenses_egp, net_profit_egp").eq("business_id", id).order("year", { ascending: false })
      : Promise.resolve({ data: null }),
    numbers
      ? supabase.from("listing_assets").select("name, description, estimated_value_egp").eq("business_id", id).order("position")
      : Promise.resolve({ data: null }),
    user ? supabase.from("listing_contacts").select("address, map_url, social_links").eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
    user?.profile?.is_buyer ? supabase.from("favorites").select("business_id").eq("business_id", id).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const paths = (photos ?? []).map((p) => p.path as string);
  const urls = await signPhotos(paths);

  return {
    listing: base,
    photos: paths.map((p) => urls.get(p)).filter((u): u is string => !!u),
    numbers: (full.data ?? null) as ListingNumbers | null,
    financials: (fin.data ?? []) as { year: number; revenue_egp: number; expenses_egp: number; net_profit_egp: number }[],
    assets: (assets.data ?? []) as { name: string; description: string | null; estimated_value_egp: number }[],
    contacts: (contacts.data ?? null) as { address: string | null; map_url: string | null; social_links: string[] } | null,
    isFavorite: !!fav.data,
  };
}

/** The signed-in buyer's favorites that are still published, plus how many were taken down. */
export async function listFavorites(user: CurrentUser) {
  const supabase = await createClient();
  const { data: favs } = await supabase.from("favorites").select("business_id, created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  const ids = (favs ?? []).map((f) => f.business_id as string);
  if (!ids.length) return { items: [] as ListingRow[], hidden: 0 };
  const { data } = await supabase.from("listings_full").select(`${BASE}, ${NUMBERS}`).in("id", ids).returns<ListingRow[]>();
  const byId = new Map((data ?? []).map((r) => [r.id, r]));
  const items = ids.map((i) => byId.get(i)).filter((r): r is ListingRow => !!r);
  const urls = await signPhotos(items.map((i) => i.cover_path).filter((p): p is string => !!p));
  for (const i of items) if (i.cover_path) i.cover_url = urls.get(i.cover_path) ?? undefined;
  return { items, hidden: ids.length - items.length };
}
