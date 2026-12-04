"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { env } from "@/lib/env";
import { RATINGS } from "@/lib/business";
import { requireAdmin } from "@/lib/admin";
import { UUID_RE } from "@/lib/seller";
import { businessApprovedEmail, businessRejectedEmail, deliverLoggedEmail, sendLoggedEmail } from "@/lib/email";

const approveSchema = z.object({
  id: z.string().regex(UUID_RE),
  rating: z.enum(RATINGS),
  reason: z.string().trim().min(5).max(300),
});
const rejectSchema = z.object({
  id: z.string().regex(UUID_RE),
  reason: z.string().trim().min(10).max(1000),
});

function back(id: string, params: string): never {
  redirect(`/admin/businesses/${id}?${params}`);
}

/** Owner's name, email and the business title, for the notification email. */
async function recipient(businessId: string) {
  const admin = createAdminClient();
  const { data: b } = await admin.from("businesses").select("title, owner_id").eq("id", businessId).maybeSingle();
  if (!b) return null;
  const [{ data: profile }, { data: user }] = await Promise.all([
    admin.from("profiles").select("full_name").eq("id", b.owner_id).maybeSingle(),
    admin.auth.admin.getUserById(b.owner_id),
  ]);
  const email = user.user?.email;
  if (!email) return null;
  return { email, name: profile?.full_name ?? "", title: b.title ?? "" };
}

function refresh(id: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/seller/${id}`);
  revalidatePath("/seller");
}

export async function approveBusiness(formData: FormData) {
  await requireAdmin();
  const parsed = approveSchema.safeParse(Object.fromEntries(formData));
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/review");
  if (!parsed.success) back(id, "error=approve_invalid");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_approve_business", { p_id: id, p_rating: parsed.data.rating, p_reason: parsed.data.reason });
  if (error) {
    console.error("approve failed", error.code, error.hint);
    back(id, `error=${error.hint === "wrong_status" ? "wrong_status" : "generic"}`);
  }

  const to = await recipient(id);
  const t = getMessages();
  let mailed = false;
  if (to) {
    mailed = await sendLoggedEmail(
      "business_approved",
      to.email,
      businessApprovedEmail({ name: to.name, title: to.title, rating: t.ratings[parsed.data.rating], reason: parsed.data.reason, link: `${env.siteUrl}/seller/${id}` }),
      id,
    );
  }
  refresh(id);
  back(id, `done=approved${mailed ? "" : "&mail=failed"}`);
}

export async function rejectBusiness(formData: FormData) {
  await requireAdmin();
  const parsed = rejectSchema.safeParse(Object.fromEntries(formData));
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/review");
  if (!parsed.success) back(id, "error=reject_invalid");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reject_business", { p_id: id, p_reason: parsed.data.reason });
  if (error) {
    console.error("reject failed", error.code, error.hint);
    back(id, `error=${error.hint === "wrong_status" ? "wrong_status" : "generic"}`);
  }

  const to = await recipient(id);
  let mailed = false;
  if (to) {
    mailed = await sendLoggedEmail(
      "business_rejected",
      to.email,
      businessRejectedEmail({ name: to.name, title: to.title, reason: parsed.data.reason, link: `${env.siteUrl}/seller/${id}` }),
      id,
    );
  }
  refresh(id);
  back(id, `done=rejected${mailed ? "" : "&mail=failed"}`);
}

/** Changing the rating of a published business doesn't email the seller. */
export async function updateRating(formData: FormData) {
  await requireAdmin();
  const parsed = approveSchema.safeParse(Object.fromEntries(formData));
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/businesses");
  if (!parsed.success) back(id, "error=approve_invalid");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_rating", { p_id: id, p_rating: parsed.data.rating, p_reason: parsed.data.reason });
  if (error) {
    console.error("rating update failed", error.code, error.hint);
    back(id, "error=wrong_status");
  }
  refresh(id);
  back(id, "done=rating");
}

export async function retryEmail(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const returnTo = String(formData.get("returnTo") ?? "/admin/emails");
  const safeReturn = returnTo.startsWith("/admin/") && !returnTo.startsWith("//") ? returnTo : "/admin/emails";
  if (!UUID_RE.test(id)) redirect(safeReturn);
  // The row must be readable by this admin through RLS before the server key resends it.
  const supabase = await createClient();
  const { data } = await supabase.from("email_log").select("id").eq("id", id).maybeSingle();
  if (!data) redirect(safeReturn);
  const ok = await deliverLoggedEmail(id);
  revalidatePath("/admin", "layout");
  const sep = safeReturn.includes("?") ? "&" : "?";
  redirect(`${safeReturn}${sep}retry=${ok ? "sent" : "failed"}`);
}

// ───────── users: suspend / restore ─────────
// The database flag hides their businesses and blocks their writes (RLS + triggers);
// the auth ban stops new sign-ins and session refreshes.
const BAN_FOREVER = "876000h"; // ~100 years

export async function setUserSuspended(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/users");
  const suspend = formData.get("suspend") === "1";

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_suspended", { p_user: id, p_suspended: suspend });
  if (error) {
    console.error("suspend failed", error.code, error.hint);
    redirect(`/admin/users/${id}?error=${error.hint === "is_admin" ? "admin" : "generic"}`);
  }
  const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, { ban_duration: suspend ? BAN_FOREVER : "none" });
  if (banError) {
    console.error("ban failed", banError.code, banError.message);
    redirect(`/admin/users/${id}?error=generic`);
  }
  revalidatePath("/", "layout");
  redirect(`/admin/users/${id}?done=${suspend ? "suspended" : "restored"}`);
}

// ───────── users: permanent deletion (only after the user asked for it) ─────────
export async function deleteUserForGood(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/admin/users");

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("is_admin, deletion_requested_at").eq("id", id).maybeSingle();
  if (!profile || profile.is_admin || !profile.deletion_requested_at) redirect(`/admin/users/${id}?error=generic`);

  // files first (they aren't removed by the database cascade), then emails sent to them, then the account
  const { data: businesses } = await admin.from("businesses").select("id").eq("owner_id", id);
  for (const b of businesses ?? []) {
    for (const bucket of ["business-docs", "business-photos"]) {
      const { data: objects } = await admin.storage.from(bucket).list(b.id, { limit: 1000 });
      if (objects?.length) await admin.storage.from(bucket).remove(objects.map((o) => `${b.id}/${o.name}`));
    }
  }
  const { data: authUser } = await admin.auth.admin.getUserById(id);
  if (authUser.user?.email) await admin.from("email_log").delete().eq("to_email", authUser.user.email);
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) {
    console.error("delete user failed", error.code, error.message);
    redirect(`/admin/users/${id}?error=generic`);
  }
  revalidatePath("/", "layout");
  redirect("/admin/users?done=deleted");
}
