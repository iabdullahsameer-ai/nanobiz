"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { getMessages } from "@/i18n";
import { env } from "@/lib/env";
import { UUID_RE } from "@/lib/seller";
import { countryName } from "@/lib/countries";
import { normalizePhone } from "@/lib/validation";
import { allow, limits } from "@/lib/rate-limit";
import { CONTACT_METHODS, REQUEST_STATUSES } from "@/lib/requests";
import { requestAdminEmail, requestBuyerEmail, requestSellerEmail, sendLoggedEmail } from "@/lib/email";

export type RequestFormState = {
  status: "idle" | "error" | "sent";
  error?: string;
  fields?: Partial<Record<"message" | "method" | "value", string>>;
  values?: { message: string; method: string; value: string };
  mailFailed?: boolean;
};

const schema = z.object({
  businessId: z.string().regex(UUID_RE),
  message: z.string().trim().min(20).max(2000),
  method: z.enum(CONTACT_METHODS),
  value: z.string().trim().min(3).max(254),
});

export async function createPurchaseRequest(_prev: RequestFormState, fd: FormData): Promise<RequestFormState> {
  const t = getMessages();
  const r = t.requests;
  const values = { message: String(fd.get("message") ?? ""), method: String(fd.get("method") ?? ""), value: String(fd.get("value") ?? "") };
  const user = await getCurrentUser();
  if (!user?.profile?.is_buyer) return { status: "error", error: r.loginBody, values };

  const parsed = schema.safeParse({ businessId: fd.get("businessId"), ...values });
  if (!parsed.success) {
    const bad = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    if (bad.has("businessId")) return { status: "error", error: t.errors.generic, values };
    return {
      status: "error",
      values,
      fields: {
        ...(bad.has("message") ? { message: r.errors.messageLength } : {}),
        ...(bad.has("method") ? { method: r.errors.method } : {}),
        ...(bad.has("value") ? { value: values.method === "email" ? r.errors.email : r.errors.phone } : {}),
      },
    };
  }
  const { businessId, message, method } = parsed.data;

  // contact: a phone in international form, or a valid email
  let contact: string | null;
  if (method === "email") {
    contact = z.string().trim().toLowerCase().email().max(254).safeParse(parsed.data.value).data ?? null;
  } else {
    contact = normalizePhone(parsed.data.value, user.profile.country);
  }
  if (!contact) return { status: "error", values, fields: { value: method === "email" ? r.errors.email : r.errors.phone } };

  if (!(await allow(limits.purchaseRequest(user.id)))) return { status: "error", error: t.errors.rateLimited, values };

  const supabase = await createClient();
  const { data: requestId, error } = await supabase.rpc("create_purchase_request", {
    p_business: businessId,
    p_message: message,
    p_method: method,
    p_value: contact,
  });
  if (error || !requestId) {
    const known: Record<string, string> = {
      already_open: r.errors.alreadyOpen,
      open_limit: r.errors.openLimit,
      not_listed: r.errors.notListed,
      own_business: r.ownBusiness,
      not_buyer: r.sellerOnly,
      suspended: t.errors.suspended,
    };
    if (!error?.hint || !known[error.hint]) console.error("purchase request failed", error?.code, error?.message);
    return { status: "error", error: (error?.hint && known[error.hint]) || t.errors.generic, values };
  }

  // Emails are logged first; a failed send never undoes the request.
  const admin = createAdminClient();
  const { data: biz } = await admin.from("businesses").select("title, owner_id").eq("id", businessId).maybeSingle();
  const title = biz?.title ?? "";
  const methodLabel = r.methods[method];
  const country = countryName(user.profile.country);
  const id = requestId as string;

  const sends: Promise<boolean>[] = [
    sendLoggedEmail(
      "request_buyer",
      user.email,
      requestBuyerEmail({ name: user.profile.full_name, title, method: methodLabel, contact, message, link: `${env.siteUrl}/requests` }),
      businessId,
      { requestId: id },
    ),
    sendLoggedEmail(
      "request_admin",
      env.adminEmail,
      requestAdminEmail({
        buyerName: user.profile.full_name,
        country,
        title,
        method: methodLabel,
        contact,
        email: user.email,
        phone: user.profile.phone ?? "",
        message,
        link: `${env.siteUrl}/admin/requests/${id}`,
      }),
      businessId,
      { requestId: id },
    ),
  ];
  if (biz?.owner_id) {
    const [{ data: owner }, { data: ownerAuth }] = await Promise.all([
      admin.from("profiles").select("full_name").eq("id", biz.owner_id).maybeSingle(),
      admin.auth.admin.getUserById(biz.owner_id),
    ]);
    if (ownerAuth.user?.email) {
      sends.push(
        sendLoggedEmail(
          "request_seller",
          ownerAuth.user.email,
          requestSellerEmail({ name: owner?.full_name ?? "", title, country, message, link: `${env.siteUrl}/seller/requests` }),
          businessId,
          { requestId: id },
        ),
      );
    }
  }
  const [buyerMailed] = await Promise.all(sends);

  revalidatePath("/requests");
  revalidatePath(`/businesses/${businessId}`);
  return { status: "sent", mailFailed: !buyerMailed };
}

export async function cancelPurchaseRequest(fd: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/requests");
  const id = String(fd.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/requests?error=1");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_purchase_request", { p_id: id });
  if (error) redirect("/requests?error=1");
  revalidatePath("/requests");
  redirect("/requests?cancelled=1");
}

export async function adminSetRequestStatus(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/requests");
  const status = z.enum(REQUEST_STATUSES).safeParse(fd.get("status"));
  if (!status.success) redirect(`/admin/requests/${id}?error=generic`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_request_status", { p_id: id, p_status: status.data });
  if (error) {
    console.error("request status failed", error.code, error.message);
    redirect(`/admin/requests/${id}?error=${error.code === "23505" ? "clash" : "generic"}`);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/requests/${id}?done=1`);
}
