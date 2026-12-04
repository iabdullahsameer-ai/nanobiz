import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentUser } from "@/lib/auth";
import { EMAIL_COLUMNS, type EmailLogRow } from "@/lib/admin";
import { UUID_RE } from "@/lib/seller";

export const REQUEST_STATUSES = ["new", "contacting", "done", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const OPEN_STATUSES: RequestStatus[] = ["new", "contacting"];
export const CONTACT_METHODS = ["phone", "whatsapp", "email"] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

export function parseRequestStatus(v: unknown): RequestStatus | null {
  return typeof v === "string" && (REQUEST_STATUSES as readonly string[]).includes(v) ? (v as RequestStatus) : null;
}

export type BuyerRequest = {
  id: string;
  business_id: string;
  buyer_id: string;
  message: string;
  contact_method: ContactMethod;
  contact_value: string;
  status: RequestStatus;
  cancelled_by: "buyer" | "admin" | null;
  created_at: string;
  status_changed_at: string;
};

const BUYER_COLUMNS = "id, business_id, buyer_id, message, contact_method, contact_value, status, cancelled_by, created_at, status_changed_at";

/** The buyer's own requests (RLS), with the title of each business that is still listed. */
export async function myRequests(user: CurrentUser) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_requests")
    .select(BUYER_COLUMNS)
    .eq("buyer_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<BuyerRequest[]>();
  if (error) throw error;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.business_id))];
  const { data: listed } = ids.length ? await supabase.from("listings").select("id, title").in("id", ids) : { data: [] };
  const titles = new Map((listed ?? []).map((l) => [l.id as string, l.title as string]));
  return rows.map((r) => ({ ...r, business_title: titles.get(r.business_id) ?? null }));
}

/** This buyer's open request on one business, if any. */
export async function openRequestFor(businessId: string, user: CurrentUser) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("purchase_requests")
    .select("id, status, created_at")
    .eq("buyer_id", user.id)
    .eq("business_id", businessId)
    .in("status", OPEN_STATUSES)
    .maybeSingle<{ id: string; status: RequestStatus; created_at: string }>();
  return data;
}

export type SellerRequest = {
  id: string;
  business_id: string;
  business_title: string | null;
  message: string;
  status: RequestStatus;
  created_at: string;
  status_changed_at: string;
  buyer_country: string;
};

/** Requests on the seller's own businesses: no buyer name or contact details (view seller_requests). */
export async function sellerRequests() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seller_requests")
    .select("id, business_id, business_title, message, status, created_at, status_changed_at, buyer_country")
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<SellerRequest[]>();
  if (error) throw error;
  return data ?? [];
}

// ───────── admin ─────────
export type AdminRequestRow = BuyerRequest & {
  business: { id: string; title: string | null; status: string; owner_id: string } | null;
  buyer: { id: string; full_name: string; country: string; suspended_at: string | null } | null;
};

const ADMIN_COLUMNS = `${BUYER_COLUMNS}, business:businesses!purchase_requests_business_id_fkey(id, title, status, owner_id), buyer:profiles!purchase_requests_buyer_id_fkey(id, full_name, country, suspended_at)`;

export async function adminListRequests(opts: { status?: RequestStatus | null; buyerId?: string; businessIds?: string[] } = {}) {
  const supabase = await createClient();
  let q = supabase.from("purchase_requests").select(ADMIN_COLUMNS).order("created_at", { ascending: false }).limit(200);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.buyerId) q = q.eq("buyer_id", opts.buyerId);
  if (opts.businessIds) q = q.in("business_id", opts.businessIds.length ? opts.businessIds : ["00000000-0000-0000-0000-000000000000"]);
  const { data, error } = await q.returns<AdminRequestRow[]>();
  if (error) throw error;
  return data ?? [];
}

export async function requestCounts() {
  const supabase = await createClient();
  const entries = await Promise.all(
    REQUEST_STATUSES.map(async (s) => {
      const { count } = await supabase.from("purchase_requests").select("id", { count: "exact", head: true }).eq("status", s);
      return [s, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<RequestStatus, number>;
}

export async function adminGetRequest(id: string) {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const { data: request } = await supabase.from("purchase_requests").select(ADMIN_COLUMNS).eq("id", id).maybeSingle<AdminRequestRow>();
  if (!request) return null;

  const admin = createAdminClient();
  const [{ data: buyerAuth }, { data: buyerProfile }, sellerProfile, { data: emails }] = await Promise.all([
    admin.auth.admin.getUserById(request.buyer_id),
    supabase.from("profiles").select("phone").eq("id", request.buyer_id).maybeSingle(),
    request.business ? supabase.from("profiles").select("id, full_name, phone").eq("id", request.business.owner_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase
      .from("email_log")
      .select(EMAIL_COLUMNS)
      .eq("request_id", id)
      .order("created_at", { ascending: false })
      .returns<EmailLogRow[]>(),
  ]);

  return {
    request,
    buyerEmail: buyerAuth.user?.email ?? "",
    buyerPhone: (buyerProfile?.phone as string | null) ?? null,
    seller: (sellerProfile.data ?? null) as { id: string; full_name: string; phone: string | null } | null,
    emails: emails ?? [],
  };
}
