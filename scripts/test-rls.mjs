// Security tests against the real Supabase project: users must not read or change
// other users' data, nor give themselves roles. Creates throwaway users and deletes them.
// Run: npm run test:rls
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishable || !secret) {
  console.error("Missing Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const tag = randomBytes(4).toString("hex");
const pw = `Test${randomBytes(6).toString("hex")}9`;
const created = [];
let bizId;
let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

async function makeUser(label, meta) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `rls-${label}-${tag}@example.com`,
    password: pw,
    email_confirm: true,
    user_metadata: meta,
  });
  if (data?.user) created.push(data.user.id);
  return { user: data?.user, error };
}

async function signIn(email) {
  const c = createClient(url, publishable, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: pw });
  if (error) throw error;
  return c;
}

try {
  const a = await makeUser("a", { full_name: "Test A", country: "EG", phone: "+201001234567", is_buyer: true, is_seller: true });
  const b = await makeUser("b", { full_name: "Test B", country: "US", phone: "+12025550123", is_buyer: true, is_seller: false });
  check("valid users get created", !a.error && !b.error, a.error?.message ?? b.error?.message);

  const badSeller = await makeUser("c", { full_name: "Test C", country: "US", phone: "+12025550124", is_buyer: false, is_seller: true });
  check("seller outside Egypt is rejected by the database", !!badSeller.error);

  const noRole = await makeUser("d", { full_name: "Test D", country: "EG", phone: "+201001234568" });
  check("signup without a role is rejected", !!noRole.error);

  const fakeAdmin = await makeUser("e", { full_name: "Test E", country: "EG", phone: "+201001234569", is_buyer: true, is_admin: true });
  if (fakeAdmin.user) {
    const { data } = await admin.from("profiles").select("is_admin").eq("id", fakeAdmin.user.id).single();
    check("is_admin in signup data is ignored", data?.is_admin === false);
  } else check("is_admin in signup data is ignored", false, fakeAdmin.error?.message);

  const ca = await signIn(a.user.email);

  const own = await ca.from("profiles").select("*").eq("id", a.user.id);
  check("user reads own profile", own.data?.length === 1, own.error?.message);

  const other = await ca.from("profiles").select("*").eq("id", b.user.id);
  check("user cannot read another user's profile", (other.data?.length ?? 0) === 0);

  const all = await ca.from("profiles").select("id");
  check("listing profiles returns only own row", all.data?.length === 1);

  const escalate = await ca.from("profiles").update({ is_admin: true }).eq("id", a.user.id);
  check("user cannot make self admin", !!escalate.error);

  const roleChange = await ca.from("profiles").update({ is_seller: false }).eq("id", a.user.id);
  check("user cannot change own role", !!roleChange.error);

  const countryChange = await ca.from("profiles").update({ country: "US" }).eq("id", a.user.id);
  check("user cannot change own country", !!countryChange.error);

  const editOther = await ca.from("profiles").update({ full_name: "Hacked" }).eq("id", b.user.id).select();
  const { data: bNow } = await admin.from("profiles").select("full_name").eq("id", b.user.id).single();
  check("user cannot edit another user's profile", (editOther.data?.length ?? 0) === 0 && bNow?.full_name === "Test B");

  const editOwn = await ca.from("profiles").update({ full_name: "Test A2" }).eq("id", a.user.id).select();
  check("user can edit own name", editOwn.data?.[0]?.full_name === "Test A2", editOwn.error?.message);

  const rl = await ca.rpc("check_rate_limit", { p_key: "x", p_max: 1, p_window_seconds: 1 });
  check("user cannot call rate limiter directly", !!rl.error);

  const reg = await ca.rpc("register_admin_email", { p_email: a.user.email });
  check("user cannot add self to admin list", !!reg.error);

  const anon = createClient(url, publishable, { auth: { persistSession: false } });
  const anonReg = await anon.rpc("register_admin_email", { p_email: "x@example.com" });
  check("visitor cannot add to admin list", !!anonReg.error);
  const anonRead = await anon.from("profiles").select("id");
  check("visitor cannot read profiles", !!anonRead.error || (anonRead.data?.length ?? 0) === 0);

  const anonInsert = await anon.from("profiles").insert({ id: crypto.randomUUID(), full_name: "x", country: "EG", phone: "+201001234560", is_buyer: true });
  check("visitor cannot insert profiles", !!anonInsert.error);

  // ───────── phase 2: businesses & files ─────────
  const cb = await signIn(b.user.email);

  const buyerBiz = await cb.from("businesses").insert({ title: null }).select("id");
  check("buyer cannot create a business", !!buyerBiz.error);

  const biz = await ca.from("businesses").insert({ title: null }).select("id, status").single();
  check("seller creates a draft", !biz.error && biz.data?.status === "draft", biz.error?.message);
  bizId = biz.data?.id;

  const year = new Date().getFullYear();
  const save = await ca.rpc("save_business", {
    p_id: bizId,
    p_business: {
      title: "كافيه تجربة", category: "cafe_restaurant", description: "وصف", governorate: "cairo", area: "مدينة نصر",
      address: "شارع", founded_year: year - 5, employees: 4, asking_price_egp: 1500000, sale_type: "full",
      sale_reason: "سفر", premises_type: "rented", monthly_rent_egp: 20000, lease_months_remaining: 30,
      transferred_debts_egp: 0, owner_operated: true, manager_salary_egp: 15000, social_links: [], details_visible_to: "buyers",
    },
    p_financials: [
      { year: year - 1, revenue_egp: 2000000, expenses_egp: 1500000, net_profit_egp: 500000 },
      { year: year - 2, revenue_egp: 1800000, expenses_egp: 1400000, net_profit_egp: 400000 },
    ],
    p_assets: [{ name: "ماكينة", description: null, estimated_value_egp: 100000 }],
  });
  check("seller saves own draft", !save.error, save.error?.message);

  const selfApprove = await ca.from("businesses").update({ status: "approved" }).eq("id", bizId);
  check("seller cannot approve own business", !!selfApprove.error);

  const steal = await ca.from("businesses").update({ owner_id: b.user.id }).eq("id", bizId);
  check("seller cannot change owner", !!steal.error);

  const otherRead = await cb.from("businesses").select("id").eq("id", bizId);
  check("other user cannot read the business", (otherRead.data?.length ?? 0) === 0);
  const otherFin = await cb.from("business_financials").select("year").eq("business_id", bizId);
  check("other user cannot read financials", (otherFin.data?.length ?? 0) === 0);
  const otherSave = await cb.rpc("save_business", { p_id: bizId, p_business: { title: "x" }, p_financials: [], p_assets: [] });
  check("other user cannot edit the business", !!otherSave.error);

  const early = await ca.rpc("submit_business", { p_id: bizId });
  check("submit without files is refused", !!early.error);

  const png = new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])], { type: "image/png" });
  const ownUp = await ca.storage.from("business-docs").upload(`${bizId}/cr-test.png`, png, { contentType: "image/png" });
  check("seller uploads to own business folder", !ownUp.error, ownUp.error?.message);

  const intrude = await cb.storage.from("business-docs").upload(`${bizId}/evil.png`, png, { contentType: "image/png" });
  check("other user cannot upload into someone's folder", !!intrude.error);

  const peek = await cb.storage.from("business-docs").download(`${bizId}/cr-test.png`);
  check("other user cannot download private documents", !!peek.error);
  const peekUrl = await cb.storage.from("business-docs").createSignedUrl(`${bizId}/cr-test.png`, 60);
  check("other user cannot get a link to private documents", !!peekUrl.error);

  const anonPeek = await anon.storage.from("business-docs").download(`${bizId}/cr-test.png`);
  check("visitor cannot download private documents", !!anonPeek.error);

  const badPath = await ca.storage.from("business-docs").upload(`not-a-business/x.png`, png, { contentType: "image/png" });
  check("upload outside a business folder is refused", !!badPath.error);

  const exe = await ca.storage.from("business-docs").upload(`${bizId}/x.exe`, new Blob(["MZ"], { type: "application/x-msdownload" }), { contentType: "application/x-msdownload" });
  check("disallowed file type is refused", !!exe.error);

  const fileInsert = await ca.from("business_files").insert({ business_id: bizId, kind: "photo", bucket: "business-photos", path: `${bizId}/fake.webp`, mime_type: "image/webp", size_bytes: 10 });
  check("seller cannot register files directly", !!fileInsert.error);

  // simulate server-registered files, then submit
  const rows = [
    ["commercial_register", "business-docs"], ["tax_card", "business-docs"], ["financials", "business-docs"],
    ["photo", "business-photos"], ["photo", "business-photos"], ["photo", "business-photos"],
  ].map(([kind, bucket], i) => ({ business_id: bizId, kind, bucket, path: `${bizId}/t${i}`, mime_type: "image/png", size_bytes: 10 }));
  await admin.from("business_files").insert(rows);
  const submit = await ca.rpc("submit_business", { p_id: bizId });
  check("complete business can be submitted", !submit.error, submit.error?.message);

  const lockedEdit = await ca.from("businesses").update({ title: "تعديل" }).eq("id", bizId).select("id");
  check("business under review is locked", (lockedEdit.data?.length ?? 0) === 0);
  const lockedUpload = await ca.storage.from("business-docs").upload(`${bizId}/late.png`, png, { contentType: "image/png" });
  check("no uploads while under review", !!lockedUpload.error);

  const otherWithdraw = await cb.rpc("withdraw_business", { p_id: bizId });
  check("other user cannot withdraw it", !!otherWithdraw.error);

  for (let i = 0; i < 4; i++) await ca.from("businesses").insert({ title: null });
  const sixth = await ca.from("businesses").insert({ title: null }).select("id");
  check("sixth business is refused (limit 5)", !!sixth.error);
} finally {
  if (bizId) await admin.storage.from("business-docs").remove([`${bizId}/cr-test.png`]);
  for (const id of created) await admin.auth.admin.deleteUser(id);
  console.log(`cleaned up ${created.length} test users`);
}

console.log(failures === 0 ? "\nAll security checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
