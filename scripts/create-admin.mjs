// Creates (or promotes) the single super-admin from ADMIN_EMAIL.
// Run: npm run admin:create
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, ADMIN_EMAIL
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.nanobiz.online").replace(/\/$/, "");

if (!url || !publishable || !secret || !email) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY or ADMIN_EMAIL in .env.local");
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(url, publishable, { auth: { persistSession: false } });

async function findUser(target) {
  for (let page = 1; page < 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

const { error: regErr } = await admin.rpc("register_admin_email", { p_email: email });
if (regErr) throw regErr;

let user = await findUser(email);

if (!user) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: "Nano Admin" },
  });
  if (error) throw error;
  user = data.user;
  console.log("Admin account created.");
} else {
  const { error } = await admin.auth.admin.updateUserById(user.id, { email_confirm: true });
  if (error) throw error;
  const { error: pErr } = await admin.from("profiles").update({ is_admin: true }).eq("id", user.id);
  if (pErr) throw pErr;
  console.log("Existing account promoted to admin.");
}

const { data: profile, error: readErr } = await admin.from("profiles").select("is_admin").eq("id", user.id).single();
if (readErr || !profile?.is_admin) {
  console.error("Admin flag not set on profile.", readErr?.message ?? "");
  process.exit(1);
}

const { error: mailErr } = await anon.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/confirm` });
if (mailErr) {
  console.error("Could not send the set-password email:", mailErr.code ?? "", mailErr.message);
  process.exit(1);
}
console.log("Set-password email sent to ADMIN_EMAIL. Open it and choose a password.");
