import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { STATUSES, type BusinessStatus, type Rating } from "@/lib/business";
import { UUID_RE, type FileRow } from "@/lib/seller";

/** Admin pages answer 404 to everyone else, so they don't even reveal they exist. */
export async function requireAdmin(nextPath = "/admin"): Promise<CurrentUser> {
  const user = await requireUser(nextPath);
  if (!user.profile?.is_admin) notFound();
  return user;
}

export function parseStatus(v: unknown): BusinessStatus | null {
  return typeof v === "string" && (STATUSES as string[]).includes(v) ? (v as BusinessStatus) : null;
}

export async function statusCounts() {
  const supabase = await createClient();
  const entries = await Promise.all(
    STATUSES.map(async (s) => {
      const { count } = await supabase.from("businesses").select("id", { count: "exact", head: true }).eq("status", s);
      return [s, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<BusinessStatus, number>;
}

export async function failedEmailCount() {
  const supabase = await createClient();
  const { count } = await supabase.from("email_log").select("id", { count: "exact", head: true }).eq("status", "failed");
  return count ?? 0;
}

export type AdminListItem = {
  id: string;
  title: string | null;
  status: BusinessStatus;
  category: string | null;
  governorate: string | null;
  asking_price_egp: number | null;
  rating: Rating | null;
  submitted_at: string | null;
  updated_at: string;
  owner: { full_name: string } | null;
};

/** RLS lets admins (and only admins) read every business. */
export async function listBusinesses(opts: { status?: BusinessStatus | null; oldestFirst?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from("businesses")
    .select("id, title, status, category, governorate, asking_price_egp, rating, submitted_at, updated_at, owner:profiles!businesses_owner_id_fkey(full_name)")
    .limit(200);
  if (opts.status) q = q.eq("status", opts.status);
  q = opts.oldestFirst ? q.order("submitted_at", { ascending: true, nullsFirst: false }) : q.order("updated_at", { ascending: false });
  const { data, error } = await q.returns<AdminListItem[]>();
  if (error) throw error;
  return data ?? [];
}

export type ReviewBusiness = {
  id: string;
  owner_id: string;
  status: BusinessStatus;
  title: string | null;
  category: string | null;
  description: string | null;
  governorate: string | null;
  area: string | null;
  address: string | null;
  map_url: string | null;
  founded_year: number | null;
  employees: number | null;
  asking_price_egp: number | null;
  sale_type: "full" | "partial" | null;
  sale_percentage: number | null;
  sale_reason: string | null;
  premises_type: "rented" | "owned" | "none" | null;
  monthly_rent_egp: number | null;
  lease_months_remaining: number | null;
  transferred_debts_egp: number | null;
  owner_operated: boolean | null;
  manager_salary_egp: number | null;
  social_links: string[];
  details_visible_to: "buyers" | "admin";
  rating: Rating | null;
  rating_reason: string | null;
  rejection_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  approved_at: string | null;
  created_at: string;
};

export type EmailLogRow = {
  id: string;
  kind: string;
  to_email: string;
  subject: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  last_error: string | null;
  business_id: string | null;
  request_id: string | null;
  created_at: string;
  sent_at: string | null;
};

export const EMAIL_COLUMNS = "id, kind, to_email, subject, status, attempts, last_error, business_id, request_id, created_at, sent_at";

/** Everything the review screen shows, with short-lived links to every private file. */
export async function getBusinessForReview(id: string) {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data: business } = await supabase.from("businesses").select("*").eq("id", id).maybeSingle<ReviewBusiness>();
  if (!business) return null;

  const [{ data: financials }, { data: assets }, { data: files }, { data: owner }, { data: emails }] = await Promise.all([
    supabase.from("business_financials").select("year, revenue_egp, expenses_egp, net_profit_egp").eq("business_id", id).order("year", { ascending: false }),
    supabase.from("business_assets").select("name, description, estimated_value_egp").eq("business_id", id).order("position"),
    supabase.from("business_files").select("id, kind, bucket, path, original_name, mime_type, size_bytes").eq("business_id", id).order("created_at"),
    supabase.from("profiles").select("full_name, country, phone").eq("id", business.owner_id).maybeSingle(),
    supabase.from("email_log").select(EMAIL_COLUMNS).eq("business_id", id).order("created_at", { ascending: false }).returns<EmailLogRow[]>(),
  ]);

  // Signed links are made with the admin's own session: storage RLS lets admins read every file.
  const fileRows = (files ?? []) as FileRow[];
  for (const bucket of ["business-docs", "business-photos"] as const) {
    const inBucket = fileRows.filter((f) => f.bucket === bucket);
    if (!inBucket.length) continue;
    const { data: signed } = await supabase.storage.from(bucket).createSignedUrls(inBucket.map((f) => f.path), 60 * 10);
    signed?.forEach((s, i) => {
      if (s.signedUrl) inBucket[i].url = s.signedUrl;
    });
  }

  // The owner's email lives in auth.users, which only the server key can read.
  const { data: authUser } = await createAdminClient().auth.admin.getUserById(business.owner_id);

  return {
    business,
    financials: (financials ?? []) as { year: number; revenue_egp: number; expenses_egp: number; net_profit_egp: number }[],
    assets: (assets ?? []) as { name: string; description: string | null; estimated_value_egp: number }[],
    files: fileRows,
    owner: { full_name: owner?.full_name ?? "", country: owner?.country ?? "", phone: owner?.phone ?? null, email: authUser.user?.email ?? "" },
    emails: emails ?? [],
  };
}

export async function listEmails(status?: "failed" | null) {
  const supabase = await createClient();
  let q = supabase.from("email_log").select(EMAIL_COLUMNS).order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  const { data, error } = await q.returns<EmailLogRow[]>();
  if (error) throw error;
  return data ?? [];
}

// ───────── users ─────────
export const USER_FILTERS = ["buyers", "sellers", "suspended", "deletion"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export type AdminUserRow = {
  id: string;
  full_name: string;
  country: string;
  phone: string | null;
  is_buyer: boolean;
  is_seller: boolean;
  is_admin: boolean;
  suspended_at: string | null;
  deletion_requested_at: string | null;
  created_at: string;
};

const USER_COLUMNS = "id, full_name, country, phone, is_buyer, is_seller, is_admin, suspended_at, deletion_requested_at, created_at";

/** Emails and sign-in times live in auth.users, which only the server key can read. */
async function authInfo() {
  const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  return new Map((data?.users ?? []).map((u) => [u.id, { email: u.email ?? "", confirmed: !!u.email_confirmed_at, lastSignIn: u.last_sign_in_at ?? null }]));
}

export async function listUsers(opts: { filter?: UserFilter | null; q?: string }) {
  const supabase = await createClient();
  let q = supabase.from("profiles").select(USER_COLUMNS, { count: "exact" }).order("created_at", { ascending: false }).limit(200);
  if (opts.filter === "buyers") q = q.eq("is_buyer", true);
  if (opts.filter === "sellers") q = q.eq("is_seller", true);
  if (opts.filter === "suspended") q = q.not("suspended_at", "is", null);
  if (opts.filter === "deletion") q = q.not("deletion_requested_at", "is", null);
  if (opts.q) q = q.ilike("full_name", `%${opts.q}%`);
  const [{ data, count, error }, info] = await Promise.all([q.returns<AdminUserRow[]>(), authInfo()]);
  if (error) throw error;
  return { items: (data ?? []).map((u) => ({ ...u, ...(info.get(u.id) ?? { email: "", confirmed: false, lastSignIn: null }) })), total: count ?? 0 };
}

export async function userCount() {
  const supabase = await createClient();
  const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true });
  return count ?? 0;
}

export async function getUser(id: string) {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select(USER_COLUMNS).eq("id", id).maybeSingle<AdminUserRow>();
  if (!profile) return null;
  const [{ data: authUser }, { data: businesses }] = await Promise.all([
    createAdminClient().auth.admin.getUserById(id),
    supabase.from("businesses").select("id, title, status, rating").eq("owner_id", id).order("created_at", { ascending: false }),
  ]);
  return {
    profile,
    email: authUser.user?.email ?? "",
    confirmed: !!authUser.user?.email_confirmed_at,
    lastSignIn: authUser.user?.last_sign_in_at ?? null,
    businesses: (businesses ?? []) as { id: string; title: string | null; status: BusinessStatus; rating: Rating | null }[],
  };
}
