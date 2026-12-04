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
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id);
  console.log(`cleaned up ${created.length} test users`);
}

console.log(failures === 0 ? "\nAll security checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
