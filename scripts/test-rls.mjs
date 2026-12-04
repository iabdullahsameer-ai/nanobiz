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
let bizId, bizData, bizFin, bizAssets;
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
    user_metadata: { terms_accepted: true, ...meta },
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
  const noTerms = await makeUser("t", { full_name: "Test T", country: "EG", phone: "+201001234572", is_buyer: true, terms_accepted: false });
  check("signup without accepting the terms is rejected", !!noTerms.error);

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
  bizData = {
    title: "كافيه تجربة", category: "cafe_restaurant", description: "وصف", governorate: "cairo", area: "مدينة نصر",
    address: "شارع", founded_year: year - 5, employees: 4, asking_price_egp: 1500000, sale_type: "full",
    sale_reason: "سفر", premises_type: "rented", monthly_rent_egp: 20000, lease_months_remaining: 30,
    transferred_debts_egp: 0, owner_operated: true, manager_salary_egp: 15000, social_links: [], details_visible_to: "buyers",
  };
  bizFin = [
    { year: year - 1, revenue_egp: 2000000, expenses_egp: 1500000, net_profit_egp: 500000 },
    { year: year - 2, revenue_egp: 1800000, expenses_egp: 1400000, net_profit_egp: 400000 },
  ];
  bizAssets = [{ name: "ماكينة", description: null, estimated_value_egp: 100000 }];
  const save = await ca.rpc("save_business", { p_id: bizId, p_business: bizData, p_financials: bizFin, p_assets: bizAssets });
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

  // ───────── phase 3: admin review, ratings, edits after approval, email log ─────────
  const status = async () => (await admin.from("businesses").select("status").eq("id", bizId).single()).data?.status;
  const saveAs = (client, patch = {}) =>
    client.rpc("save_business", { p_id: bizId, p_business: { ...bizData, ...patch }, p_financials: bizFin, p_assets: bizAssets });

  const selfApproveRpc = await ca.rpc("admin_approve_business", { p_id: bizId, p_rating: "bargain", p_reason: "سعر ممتاز" });
  check("seller cannot call the approve function", !!selfApproveRpc.error);
  const selfRate = await ca.from("businesses").update({ rating: "bargain" }).eq("id", bizId);
  check("seller cannot write a rating", !!selfRate.error);
  const buyerReject = await cb.rpc("admin_reject_business", { p_id: bizId, p_reason: "سبب طويل كفاية للاختبار" });
  check("buyer cannot reject businesses", !!buyerReject.error);

  const log = await admin.from("email_log").insert({ kind: "test", to_email: "x@example.com", subject: "s", html: "h", text_body: "t", business_id: bizId }).select("id").single();
  const sellerLog = await ca.from("email_log").select("id").eq("id", log.data?.id);
  check("seller cannot read the email log", (sellerLog.data?.length ?? 0) === 0);
  const sellerLogWrite = await ca.from("email_log").insert({ kind: "x", to_email: "x@example.com", subject: "s", html: "h", text_body: "t" });
  check("seller cannot write to the email log", !!sellerLogWrite.error);

  const adm = await makeUser("adm", { full_name: "Test Admin", country: "EG", phone: "+201001234570", is_buyer: true });
  await admin.from("profiles").update({ is_admin: true }).eq("id", adm.user.id);
  const cadm = await signIn(adm.user.email);

  const adminLog = await cadm.from("email_log").select("id").eq("id", log.data?.id);
  check("admin reads the email log", adminLog.data?.length === 1, adminLog.error?.message);
  await admin.from("email_log").delete().eq("id", log.data?.id);
  const adminRead = await cadm.from("businesses").select("id").eq("id", bizId);
  check("admin reads any business", adminRead.data?.length === 1);
  const adminDoc = await cadm.storage.from("business-docs").createSignedUrl(`${bizId}/cr-test.png`, 60);
  check("admin gets links to private documents", !adminDoc.error, adminDoc.error?.message);

  const shortReject = await cadm.rpc("admin_reject_business", { p_id: bizId, p_reason: "قصير" });
  check("rejection needs a written reason (10+ chars)", !!shortReject.error);
  const noRating = await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: null, p_reason: "سبب" });
  check("approval needs a rating", !!noRating.error);
  const badRating = await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "cheap", p_reason: "سبب مقبول" });
  check("approval refuses unknown ratings", !!badRating.error);

  const reject = await cadm.rpc("admin_reject_business", { p_id: bizId, p_reason: "السجل التجاري مش واضح، ارفع نسخة أوضح." });
  check("admin rejects with a reason", !reject.error && (await status()) === "rejected", reject.error?.message);
  const resubmit = await ca.rpc("submit_business", { p_id: bizId });
  check("seller resubmits after rejection", !resubmit.error && (await status()) === "pending_review", resubmit.error?.message);

  const approve = await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "fair", p_reason: "السعر 3 أضعاف الربح المعدل" });
  check("admin approves with a rating", !approve.error && (await status()) === "approved", approve.error?.message);

  const direct = await ca.from("businesses").update({ asking_price_egp: 1 }).eq("id", bizId).select("id");
  check("seller cannot change an approved business directly", (direct.data?.length ?? 0) === 0);

  const minor = await saveAs(ca, { title: "كافيه تجربة معدّل", description: "وصف أطول" });
  check("non-substantive edit keeps it published", minor.data === "saved" && (await status()) === "approved", minor.error?.message);

  const blank = await saveAs(ca, { title: null });
  check("approved business cannot be saved incomplete", !!blank.error && (await status()) === "approved");

  const otherEdit = await saveAs(cb, { title: "اختراق" });
  check("other user cannot edit an approved business", !!otherEdit.error);

  const major = await saveAs(ca, { asking_price_egp: 1900000 });
  check("price change sends it back to review", major.data === "review" && (await status()) === "pending_review", major.error?.message);

  await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "overpriced", p_reason: "السعر فوق النطاق العادل" });
  await admin.from("business_files").insert({ business_id: bizId, kind: "tax_card", bucket: "business-docs", path: `${bizId}/t-new`, mime_type: "image/png", size_bytes: 10 });
  check("a new document sends it back to review", (await status()) === "pending_review");

  await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "overpriced", p_reason: "السعر فوق النطاق العادل" });
  const { data: onePhoto } = await admin.from("business_files").select("id").eq("business_id", bizId).eq("kind", "photo").limit(1).single();
  const dropPhoto = await ca.from("business_files").delete().eq("id", onePhoto.id).select("id");
  check("published business keeps at least 3 photos", !!dropPhoto.error && dropPhoto.error.hint === "min_files", dropPhoto.error?.message);
  check("…and stays published", (await status()) === "approved");

  const sellerRerate = await ca.rpc("admin_update_rating", { p_id: bizId, p_rating: "bargain", p_reason: "لقطة فعلا" });
  check("seller cannot change the rating", !!sellerRerate.error);
  const rerate = await cadm.rpc("admin_update_rating", { p_id: bizId, p_rating: "bargain", p_reason: "بعد مراجعة الأصول: لقطة" });
  const { data: rated } = await admin.from("businesses").select("rating").eq("id", bizId).single();
  check("admin edits the rating", !rerate.error && rated?.rating === "bargain", rerate.error?.message);

  const unpublish = await cadm.rpc("admin_reject_business", { p_id: bizId, p_reason: "البيزنس اتقفل حسب كلام المالك." });
  check("admin can pull a published business", !unpublish.error && (await status()) === "rejected", unpublish.error?.message);

  // ───────── phase 4: what visitors, buyers and others can see; favorites ─────────
  const hiddenNow = await anon.from("listings").select("id").eq("id", bizId);
  check("pulled business is not listed", (hiddenNow.data?.length ?? 0) === 0);
  const hiddenDirect = await cb.from("listings_full").select("id").eq("id", bizId);
  check("pulled business is hidden from buyers too", (hiddenDirect.data?.length ?? 0) === 0);

  await ca.rpc("submit_business", { p_id: bizId });
  const pendingListed = await anon.from("listings").select("id").eq("id", bizId);
  check("business under review is not listed", (pendingListed.data?.length ?? 0) === 0);
  await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "fair", p_reason: "في النطاق العادل" });

  const pub = await anon.from("listings").select("id, title, rating").eq("id", bizId);
  check("approved business is listed for visitors", pub.data?.length === 1, pub.error?.message);
  const pubAddr = await anon.from("listings").select("address").eq("id", bizId);
  check("visitors cannot get the address from listings", !!pubAddr.error);
  const pubOwner = await anon.from("listings").select("owner_id").eq("id", bizId);
  check("listings never expose the owner", !!pubOwner.error);
  const anonFull = await anon.from("listings_full").select("id");
  check("visitors cannot read the numbers", !!anonFull.error);
  const anonFin = await anon.from("listing_financials").select("year");
  check("visitors cannot read financial years", !!anonFin.error);
  const anonContacts = await anon.from("listing_contacts").select("id");
  check("visitors cannot read contacts", !!anonContacts.error);
  const anonFav = await anon.from("favorites").select("business_id");
  check("visitors cannot read favorites", !!anonFav.error || (anonFav.data?.length ?? 0) === 0);

  const s = await makeUser("s", { full_name: "Test Seller Only", country: "EG", phone: "+201001234571", is_buyer: false, is_seller: true });
  const cs = await signIn(s.user.email);
  const sellerFull = await cs.from("listings_full").select("id").eq("id", bizId);
  check("seller-only account cannot see the numbers", (sellerFull.data?.length ?? 0) === 0);
  const sellerContacts = await cs.from("listing_contacts").select("id").eq("id", bizId);
  check("seller-only account cannot see contacts", (sellerContacts.data?.length ?? 0) === 0);

  const buyerFull = await cb.from("listings_full").select("payback_years, adjusted_profit_egp").eq("id", bizId).single();
  // price 1,900,000 ÷ (500,000 − 12 × 15,000) = 5.9375 → 5.9
  check("buyer sees numbers with payback years", Number(buyerFull.data?.payback_years) === 5.9, JSON.stringify(buyerFull.data ?? buyerFull.error));
  const buyerFin = await cb.from("listing_financials").select("year").eq("business_id", bizId);
  check("buyer sees financial years", buyerFin.data?.length === 2);
  const buyerContacts = await cb.from("listing_contacts").select("address").eq("id", bizId);
  check("buyer sees address when seller allowed buyers", buyerContacts.data?.length === 1);
  await saveAs(ca, { title: "كافيه تجربة معدّل", description: "وصف أطول", asking_price_egp: 1900000, details_visible_to: "admin" });
  const buyerContacts2 = await cb.from("listing_contacts").select("address").eq("id", bizId);
  check("buyer cannot see address when seller chose admin only", (buyerContacts2.data?.length ?? 0) === 0);
  const adminContacts = await cadm.from("listing_contacts").select("address").eq("id", bizId);
  check("admin still sees the address", adminContacts.data?.length === 1);
  check("visibility change keeps it published", (await status()) === "approved");

  const photoPath = `${bizId}/${crypto.randomUUID()}.png`;
  const photoUp = await ca.storage.from("business-photos").upload(photoPath, png, { contentType: "image/png" });
  await admin.from("business_files").insert({ business_id: bizId, kind: "photo", bucket: "business-photos", path: photoPath, mime_type: "image/png", size_bytes: 12 });
  const anonPhoto = await anon.storage.from("business-photos").createSignedUrl(photoPath, 60);
  check("visitors get links to photos of approved businesses", !photoUp.error && !anonPhoto.error, photoUp.error?.message ?? anonPhoto.error?.message);
  const anonDoc = await anon.storage.from("business-docs").createSignedUrl(`${bizId}/cr-test.png`, 60);
  check("visitors still cannot get links to documents", !!anonDoc.error);
  const buyerDoc = await cb.storage.from("business-docs").createSignedUrl(`${bizId}/cr-test.png`, 60);
  check("buyers cannot get links to documents", !!buyerDoc.error);

  const fav = await cb.from("favorites").insert({ business_id: bizId });
  check("buyer adds an approved business to favorites", !fav.error, fav.error?.message);
  const favOther = await cb.from("favorites").insert({ business_id: bizId, user_id: a.user.id });
  check("buyer cannot add favorites for someone else", !!favOther.error);
  const peekFav = await ca.from("favorites").select("business_id").eq("user_id", b.user.id);
  check("users cannot see other users' favorites", (peekFav.data?.length ?? 0) === 0);
  const sellerFav = await cs.from("favorites").insert({ business_id: bizId });
  check("seller-only account cannot add favorites", !!sellerFav.error);
  const { data: draftBiz } = await ca.from("businesses").select("id").eq("status", "draft").limit(1).single();
  const favDraft = await cb.from("favorites").insert({ business_id: draftBiz.id });
  check("cannot favorite an unpublished business", !!favDraft.error);

  await cadm.rpc("admin_reject_business", { p_id: bizId, p_reason: "سحب للاختبار بعد المفضلة." });
  const photoAfter = await anon.storage.from("business-photos").createSignedUrl(photoPath, 60);
  check("photos stop being public when a business is pulled", !!photoAfter.error);
  const favGone = await cb.from("listings_full").select("id").eq("id", bizId);
  check("pulled business disappears for buyers who saved it", (favGone.data?.length ?? 0) === 0);
  const unfav = await cb.from("favorites").delete().eq("business_id", bizId).select("business_id");
  check("buyer removes a favorite", unfav.data?.length === 1, unfav.error?.message);

  // ───────── phase 5: purchase requests ─────────
  await ca.rpc("submit_business", { p_id: bizId });
  await cadm.rpc("admin_approve_business", { p_id: bizId, p_rating: "fair", p_reason: "في النطاق العادل" });
  const req = (c, extra = {}) =>
    c.rpc("create_purchase_request", { p_business: bizId, p_message: "أنا مهتم بالبيزنس ده وعايز أعرف تفاصيل أكتر عن الإيجار.", p_method: "whatsapp", p_value: "+12025550123", ...extra });

  const anonReq = await req(anon);
  check("visitors cannot send purchase requests", !!anonReq.error);
  const sellerReq = await req(cs);
  check("seller-only account cannot send purchase requests", sellerReq.error?.hint === "not_buyer", sellerReq.error?.message);
  const ownReq = await req(ca);
  check("owner cannot request their own business", ownReq.error?.hint === "own_business", ownReq.error?.message);
  const draftReq = await req(cb, { p_business: draftBiz.id });
  check("no requests on unpublished businesses", draftReq.error?.hint === "not_listed", draftReq.error?.message);
  const badContact = await req(cb, { p_value: "not a phone" });
  check("contact value is validated in the database", !!badContact.error);
  const shortMsg = await req(cb, { p_message: "قصيرة" });
  check("too-short message is refused", !!shortMsg.error);
  const directReq = await cb.from("purchase_requests").insert({ business_id: bizId, buyer_id: b.user.id, message: "x".repeat(30), contact_method: "email", contact_value: "a@b.co" });
  check("requests cannot be inserted directly", !!directReq.error);

  const r1 = await req(cb);
  check("buyer sends a purchase request", !r1.error && !!r1.data, r1.error?.message);
  const dup = await req(cb);
  check("only one open request per business", dup.error?.hint === "already_open", dup.error?.message);

  const ownReqRow = await cb.from("purchase_requests").select("id, contact_value").eq("id", r1.data);
  check("buyer reads own request", ownReqRow.data?.length === 1);
  const peekReq = await cs.from("purchase_requests").select("id").eq("id", r1.data);
  check("other users cannot read someone's request", (peekReq.data?.length ?? 0) === 0);
  const ownerRaw = await ca.from("purchase_requests").select("id").eq("id", r1.data);
  check("seller cannot read the raw request (contact details)", (ownerRaw.data?.length ?? 0) === 0);
  const sellerView = await ca.from("seller_requests").select("id, message, status, buyer_country").eq("id", r1.data);
  check("seller sees the request with the buyer's country only", sellerView.data?.[0]?.buyer_country === "US", JSON.stringify(sellerView.data ?? sellerView.error));
  const sellerContact = await ca.from("seller_requests").select("contact_value").eq("id", r1.data);
  check("seller view has no contact details", !!sellerContact.error);
  const sellerName = await ca.from("seller_requests").select("buyer_id").eq("id", r1.data);
  check("seller view has no buyer id", !!sellerName.error);
  const otherSellerView = await cs.from("seller_requests").select("id");
  check("other sellers see no requests", (otherSellerView.data?.length ?? 0) === 0);
  const anonView = await anon.from("seller_requests").select("id");
  check("visitors cannot read seller requests", !!anonView.error || (anonView.data?.length ?? 0) === 0);

  const selfStatus = await cb.from("purchase_requests").update({ status: "done" }).eq("id", r1.data);
  check("buyer cannot change the status directly", !!selfStatus.error);
  const buyerAdminRpc = await cb.rpc("admin_set_request_status", { p_id: r1.data, p_status: "done" });
  check("buyer cannot use the admin status function", !!buyerAdminRpc.error);
  const sellerAdminRpc = await ca.rpc("admin_set_request_status", { p_id: r1.data, p_status: "done" });
  check("seller cannot change request status", !!sellerAdminRpc.error);

  const allReqs = await cadm.from("purchase_requests").select("id").eq("id", r1.data);
  check("admin reads every request", allReqs.data?.length === 1);
  const contacting = await cadm.rpc("admin_set_request_status", { p_id: r1.data, p_status: "contacting" });
  const { data: afterC } = await admin.from("purchase_requests").select("status").eq("id", r1.data).single();
  check("admin moves a request to contacting", !contacting.error && afterC?.status === "contacting", contacting.error?.message);
  const otherCancel = await ca.rpc("cancel_purchase_request", { p_id: r1.data });
  check("others cannot cancel someone's request", !!otherCancel.error);
  const cancel = await cb.rpc("cancel_purchase_request", { p_id: r1.data });
  const { data: afterX } = await admin.from("purchase_requests").select("status, cancelled_by").eq("id", r1.data).single();
  check("buyer cancels own open request", !cancel.error && afterX?.status === "cancelled" && afterX?.cancelled_by === "buyer", cancel.error?.message);
  const r2 = await req(cb);
  check("buyer can send a new request after cancelling", !r2.error, r2.error?.message);
  const reopen = await cadm.rpc("admin_set_request_status", { p_id: r1.data, p_status: "new" });
  check("reopening clashes with the newer open request", reopen.error?.code === "23505", reopen.error?.message);

  // ───────── phase 5: suspending accounts ─────────
  const selfSuspend = await cb.rpc("admin_set_suspended", { p_user: a.user.id, p_suspended: true });
  check("non-admins cannot suspend accounts", !!selfSuspend.error);
  const suspendAdmin = await cadm.rpc("admin_set_suspended", { p_user: adm.user.id, p_suspended: true });
  check("admins cannot be suspended", !!suspendAdmin.error);

  const suspendSeller = await cadm.rpc("admin_set_suspended", { p_user: a.user.id, p_suspended: true });
  check("admin suspends a seller", !suspendSeller.error, suspendSeller.error?.message);
  const goneListing = await anon.from("listings").select("id").eq("id", bizId);
  check("suspended seller's business leaves the site", (goneListing.data?.length ?? 0) === 0);
  const goneForBuyer = await cb.from("listings_full").select("id").eq("id", bizId);
  check("…for buyers too", (goneForBuyer.data?.length ?? 0) === 0);
  const goneReq = await req(cb, { p_value: "+12025550124" });
  check("no requests on a suspended seller's business", !!goneReq.error);
  const suspendedSave = await saveAs(ca, { title: "محاولة بعد الإيقاف", description: "وصف", asking_price_egp: 1900000, details_visible_to: "admin" });
  check("suspended seller cannot edit", !!suspendedSave.error);
  const suspendedNew = await ca.from("businesses").insert({ title: null });
  check("suspended seller cannot create businesses", !!suspendedNew.error);
  const suspendedProfile = await ca.from("profiles").update({ full_name: "Test A3" }).eq("id", a.user.id).select("id");
  check("suspended user cannot edit their profile", !!suspendedProfile.error || (suspendedProfile.data?.length ?? 0) === 0);

  const restoreSeller = await cadm.rpc("admin_set_suspended", { p_user: a.user.id, p_suspended: false });
  const backListing = await anon.from("listings").select("id").eq("id", bizId);
  check("restored seller's business is listed again", !restoreSeller.error && backListing.data?.length === 1, restoreSeller.error?.message);

  await cadm.rpc("admin_set_suspended", { p_user: b.user.id, p_suspended: true });
  const suspendedBuyerNumbers = await cb.from("listings_full").select("id").eq("id", bizId);
  check("suspended buyer loses access to the numbers", (suspendedBuyerNumbers.data?.length ?? 0) === 0);
  await cb.rpc("cancel_purchase_request", { p_id: r2.data });
  const suspendedReq = await req(cb);
  check("suspended buyer cannot send requests", suspendedReq.error?.hint === "not_buyer", suspendedReq.error?.message);
  const suspendedFav = await cb.from("favorites").insert({ business_id: bizId });
  check("suspended buyer cannot add favorites", !!suspendedFav.error);
  await cadm.rpc("admin_set_suspended", { p_user: b.user.id, p_suspended: false });
  const restoredFav = await cb.from("favorites").insert({ business_id: bizId });
  check("restored buyer can use the site again", !restoredFav.error, restoredFav.error?.message);

  await admin.storage.from("business-photos").remove([photoPath]);
} finally {
  if (bizId) await admin.storage.from("business-docs").remove([`${bizId}/cr-test.png`]);
  for (const id of created) await admin.auth.admin.deleteUser(id);
  console.log(`cleaned up ${created.length} test users`);
}

console.log(failures === 0 ? "\nAll security checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
