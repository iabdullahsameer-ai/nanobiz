import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { FILE_KINDS, type BusinessStatus, type Draft, type FileCounts, type FileKind, type Rating } from "@/lib/business";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requireSeller(nextPath = "/seller"): Promise<CurrentUser> {
  const user = await requireUser(nextPath);
  if (!user.profile?.is_seller) redirect("/seller/not-allowed");
  return user;
}

export type BusinessRow = Omit<Draft, "financials" | "assets"> & {
  id: string;
  status: BusinessStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  updated_at: string;
  rating: Rating | null;
  rating_reason: string | null;
};

export type FileRow = {
  id: string;
  kind: FileKind;
  bucket: string;
  path: string;
  original_name: string | null;
  mime_type: string;
  size_bytes: number;
  url?: string;
};

const BUSINESS_COLUMNS =
  "id, status, rejection_reason, submitted_at, updated_at, rating, rating_reason, title, category, description, governorate, area, address, map_url, founded_year, employees, asking_price_egp, sale_type, sale_percentage, sale_reason, premises_type, monthly_rent_egp, lease_months_remaining, transferred_debts_egp, owner_operated, manager_salary_egp, social_links, details_visible_to";

export async function listMyBusinesses(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select("id, title, status, rejection_reason, rating, updated_at, category, governorate")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

/** Statuses in which the owner may change data and files (approved: substantive changes go back to review). */
export function isEditable(status: BusinessStatus) {
  return status === "draft" || status === "rejected" || status === "approved";
}

/** Loads one of the signed-in seller's businesses with everything the form needs (RLS-checked). */
export async function getMyBusiness(id: string, userId: string) {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data: business } = await supabase
    .from("businesses")
    .select(BUSINESS_COLUMNS)
    .eq("id", id)
    .eq("owner_id", userId)
    .maybeSingle<BusinessRow>();
  if (!business) return null;

  const [{ data: financials }, { data: assets }, { data: files }] = await Promise.all([
    supabase.from("business_financials").select("year, revenue_egp, expenses_egp, net_profit_egp").eq("business_id", id).order("year", { ascending: false }),
    supabase.from("business_assets").select("name, description, estimated_value_egp").eq("business_id", id).order("position"),
    supabase.from("business_files").select("id, kind, bucket, path, original_name, mime_type, size_bytes").eq("business_id", id).order("created_at"),
  ]);

  const fileRows = (files ?? []) as FileRow[];
  const photos = fileRows.filter((f) => f.kind === "photo");
  if (photos.length) {
    const { data: signed } = await supabase.storage.from("business-photos").createSignedUrls(photos.map((p) => p.path), 60 * 30);
    signed?.forEach((s, i) => {
      if (s.signedUrl) photos[i].url = s.signedUrl;
    });
  }

  const counts = Object.fromEntries(FILE_KINDS.map((k) => [k, fileRows.filter((f) => f.kind === k).length])) as FileCounts;
  return { business, financials: financials ?? [], assets: assets ?? [], files: fileRows, counts };
}
