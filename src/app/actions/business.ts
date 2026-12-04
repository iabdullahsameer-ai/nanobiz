"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { draftSchema, FILE_RULES, missingItems, type Draft, type FileKind, type MissingKey } from "@/lib/business";
import { getMyBusiness, isEditable, requireSeller, UUID_RE } from "@/lib/seller";

export type SaveResult = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  missing?: MissingKey[];
  submitted?: boolean;
  /** an approved business went back to review because of a substantive change */
  toReview?: boolean;
};

function m() {
  return getMessages().form;
}

function cleanPayload(d: Draft) {
  const { financials, assets, ...business } = d;
  return {
    business,
    financials: financials.filter((f) => f.year != null && f.revenue_egp != null && f.expenses_egp != null && f.net_profit_egp != null),
    assets: assets.filter((a) => a.name && a.estimated_value_egp != null),
  };
}

function zodToFields(issues: { path: PropertyKey[]; message: string }[]) {
  const errs = m().errors as Record<string, string>;
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path.map(String).join(".");
    if (!out[key]) out[key] = errs[i.message] ?? errs.invalid;
  }
  return out;
}

async function save(id: string, raw: unknown): Promise<SaveResult & { draft?: Draft }> {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: m().errors.invalid, fieldErrors: zodToFields(parsed.error.issues) };

  const { business, financials, assets } = cleanPayload(parsed.data);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_business", {
    p_id: id,
    p_business: business,
    p_financials: financials,
    p_assets: assets,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, message: m().errors.notEditable };
    // an approved business can't be saved incomplete: the database refuses with a hint
    if (error.code === "P0001") return { ok: false, message: m().errors.incomplete };
    console.error("save_business failed", error.code, error.message);
    return { ok: false, message: getMessages().errors.generic };
  }
  return { ok: true, draft: parsed.data, toReview: data === "review" };
}

export async function createBusiness() {
  await requireSeller();
  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").insert({ title: null }).select("id").single();
  if (error || !data) {
    if (error?.hint === "limit_reached") redirect("/seller?limit=1");
    console.error("create business failed", error?.code, error?.message);
    redirect("/seller?error=1");
  }
  redirect(`/seller/${data.id}`);
}

export async function saveBusinessDraft(id: string, raw: unknown): Promise<SaveResult> {
  const user = await requireSeller();
  if (!UUID_RE.test(id)) return { ok: false, message: m().errors.notEditable };
  const res = await save(id, raw);
  if (!res.ok) return res;
  const loaded = await getMyBusiness(id, user.id);
  revalidatePath(`/seller/${id}`);
  return { ok: true, message: m().saved, missing: loaded ? missingItems(res.draft!, loaded.counts) : [] };
}

export async function submitBusiness(id: string, raw: unknown): Promise<SaveResult> {
  const user = await requireSeller();
  if (!UUID_RE.test(id)) return { ok: false, message: m().errors.notEditable };
  const res = await save(id, raw);
  if (!res.ok) return res;

  const loaded = await getMyBusiness(id, user.id);
  if (!loaded) return { ok: false, message: m().errors.notEditable };
  const missing = missingItems(res.draft!, loaded.counts);
  if (missing.length) return { ok: false, message: m().errors.incomplete, missing };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_business", { p_id: id });
  if (error) {
    console.error("submit_business refused", error.code, error.hint);
    return { ok: false, message: m().errors.incomplete, missing };
  }
  revalidatePath("/seller");
  revalidatePath(`/seller/${id}`);
  return { ok: true, submitted: true, message: m().submitted };
}

/** Edits to a published business: saved directly, or sent back to review if substantive (decided in the database). */
export async function saveApprovedChanges(id: string, raw: unknown): Promise<SaveResult> {
  const user = await requireSeller();
  if (!UUID_RE.test(id)) return { ok: false, message: m().errors.notEditable };
  const loaded = await getMyBusiness(id, user.id);
  if (!loaded || loaded.business.status !== "approved") return { ok: false, message: m().errors.notEditable };

  const parsed = draftSchema.safeParse(raw);
  if (parsed.success) {
    const missing = missingItems(parsed.data, loaded.counts);
    if (missing.length) return { ok: false, message: m().errors.incomplete, missing };
  }
  const res = await save(id, raw);
  if (!res.ok) return res;
  revalidatePath("/seller");
  revalidatePath(`/seller/${id}`);
  return { ok: true, toReview: res.toReview, submitted: res.toReview, message: res.toReview ? m().changesToReview : m().changesSaved };
}

export async function withdrawBusiness(formData: FormData) {
  await requireSeller();
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/seller");
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_business", { p_id: id });
  if (error) console.error("withdraw failed", error.code);
  revalidatePath(`/seller/${id}`);
  redirect(`/seller/${id}`);
}

export async function deleteDraft(formData: FormData) {
  const user = await requireSeller();
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/seller");
  const loaded = await getMyBusiness(id, user.id);
  if (!loaded || loaded.business.status !== "draft") redirect("/seller");

  const supabase = await createClient();
  const { error } = await supabase.from("businesses").delete().eq("id", id);
  if (!error) {
    const admin = createAdminClient();
    for (const bucket of ["business-docs", "business-photos"]) {
      const paths = loaded.files.filter((f) => f.bucket === bucket).map((f) => f.path);
      if (paths.length) await admin.storage.from(bucket).remove(paths);
    }
  } else console.error("delete draft failed", error.code);
  revalidatePath("/seller");
  redirect("/seller");
}

// ───────── files ─────────
export type FileResult = { ok: boolean; message?: string };

/**
 * The browser uploads straight to private storage (RLS lets only the owner of an editable
 * business write into its folder). This then checks the stored object on the server and records it.
 */
export async function registerFile(businessId: string, kind: FileKind, path: string, originalName: string): Promise<FileResult> {
  const user = await requireSeller();
  const fm = m().files;
  const rule = FILE_RULES[kind];
  const admin = createAdminClient();
  const fileName = path.split("/")[1] ?? "";
  const valid = rule && UUID_RE.test(businessId) && path.startsWith(`${businessId}/`) && /^[0-9a-f-]{36}\.(pdf|jpg|jpeg|png|webp)$/i.test(fileName);
  if (!valid) return { ok: false, message: fm.failed };

  const loaded = await getMyBusiness(businessId, user.id);
  // on an approved business, a new document sends it back to review (database trigger)
  const editable = loaded && isEditable(loaded.business.status);
  const discard = async (message: string) => {
    await admin.storage.from(rule.bucket).remove([path]);
    return { ok: false, message };
  };
  if (!editable) return discard(m().errors.notEditable);
  if (loaded.counts[kind] >= rule.max) return discard(fm.tooMany);

  const { data: listed } = await admin.storage.from(rule.bucket).list(businessId, { search: fileName, limit: 1 });
  const obj = listed?.find((o) => o.name === fileName);
  const size = Number(obj?.metadata?.size ?? 0);
  const mime = String(obj?.metadata?.mimetype ?? "");
  if (!obj) return { ok: false, message: fm.failed };
  if (!(rule.mimes as readonly string[]).includes(mime)) return discard(fm.badType);
  if (size <= 0 || size > rule.maxBytes) return discard(fm.tooBig);

  const { error } = await admin.from("business_files").insert({
    business_id: businessId,
    kind,
    bucket: rule.bucket,
    path,
    original_name: originalName.slice(0, 200),
    mime_type: mime,
    size_bytes: size,
  });
  if (error) {
    console.error("register file failed", error.code, error.message);
    return discard(fm.failed);
  }
  revalidatePath(`/seller/${businessId}`);
  revalidatePath("/seller");
  return { ok: true };
}

export async function deleteFile(fileId: string): Promise<FileResult> {
  await requireSeller();
  if (!UUID_RE.test(fileId)) return { ok: false };
  const supabase = await createClient();
  // RLS: only the owner of an editable business can delete; returns the row so we know the path
  const { data, error } = await supabase.from("business_files").delete().eq("id", fileId).select("bucket, path, business_id").maybeSingle();
  if (error?.hint === "min_files") return { ok: false, message: m().files.minFiles };
  if (error || !data) return { ok: false, message: m().errors.notEditable };
  await createAdminClient().storage.from(data.bucket).remove([data.path]);
  revalidatePath(`/seller/${data.business_id}`);
  revalidatePath("/seller");
  return { ok: true };
}
