// Restores a backup made by scripts/backup.mjs into a NEW, EMPTY Supabase project.
//
//   1. create the new project, put its keys in .env.local, run: npx supabase db push
//   2. npm run restore -- "<backup folder>"            → checks the backup only (changes nothing)
//   3. npm run restore -- "<backup folder>" --apply    → writes everything into the new project
//
// Safety: --apply refuses to run if the target project already has any account,
// so it can never overwrite the live site by mistake.
// Passwords are never in a backup: after a restore everyone signs in with «نسيت الباسورد».
import { createClient } from "@supabase/supabase-js";
import { readFile, readdir, stat } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { join, relative, sep } from "node:path";

const folder = process.argv[2];
const apply = process.argv.includes("--apply");
if (!folder) {
  console.error('Usage: npm run restore -- "<backup folder>" [--apply]');
  process.exit(1);
}

const TABLES = ["profiles", "businesses", "business_financials", "business_assets", "business_files", "favorites", "purchase_requests", "email_log"];
const KEYS = { business_financials: "business_id,year", favorites: "user_id,business_id" };
const read = async (name) => JSON.parse(await readFile(join(folder, "db", `${name}.json`), "utf8"));

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir).catch(() => [])) {
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

// ── check (always) ──
const data = { auth_users: await read("auth_users") };
for (const t of TABLES) data[t] = await read(t);
const files = {};
for (const bucket of ["business-docs", "business-photos"]) files[bucket] = await walk(join(folder, "files", bucket));
const rel = (bucket, p) => relative(join(folder, "files", bucket), p).split(sep).join("/");

console.log("Backup contents:");
console.log(`  accounts: ${data.auth_users.length}`);
for (const t of TABLES) console.log(`  ${t}: ${data[t].length}`);
for (const [b, list] of Object.entries(files)) console.log(`  files in ${b}: ${list.length}`);
const missing = data.business_files.filter((f) => !files[f.bucket]?.some((p) => rel(f.bucket, p) === f.path));
console.log(missing.length ? `  WARNING: ${missing.length} file record(s) have no file in the backup` : "  every file record has its file");
if (!apply) {
  console.log("\nCheck only. Nothing was changed. Add --apply to restore into the (new, empty) project in .env.local.");
  process.exit(0);
}

// ── apply ──
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { count, error: countError } = await db.from("profiles").select("id", { count: "exact", head: true });
if (countError || count) {
  console.error(`\nRefused: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host} is not a new, empty project (${countError?.message ?? `${count} account(s)`}).`);
  process.exit(1);
}
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
};

// admins first, so the signup trigger gives them admin profiles
const admins = new Set(data.profiles.filter((p) => p.is_admin).map((p) => p.id));
for (const u of data.auth_users) if (admins.has(u.id)) must(await db.rpc("register_admin_email", { p_email: u.email }), "admin email");

for (const u of data.auth_users) {
  must(
    await db.auth.admin.createUser({
      id: u.id,
      email: u.email,
      password: randomBytes(24).toString("base64url"),
      email_confirm: !!u.email_confirmed_at,
      user_metadata: { ...u.user_metadata, terms_accepted: true },
    }),
    `account ${u.email}`,
  );
}
must(await db.from("profiles").upsert(data.profiles), "profiles");
for (const p of data.profiles) if (p.suspended_at) await db.auth.admin.updateUserById(p.id, { ban_duration: "876000h" });

// a trigger creates businesses as drafts; their real status is written back at the end
if (data.businesses.length) must(await db.from("businesses").upsert(data.businesses), "businesses");
for (const t of TABLES.slice(2)) {
  for (let i = 0; i < data[t].length; i += 500) {
    must(await db.from(t).upsert(data[t].slice(i, i + 500), KEYS[t] ? { onConflict: KEYS[t] } : undefined), t);
  }
}
for (const b of data.businesses) must(await db.from("businesses").update(b).eq("id", b.id), `business ${b.id}`);

for (const [bucket, list] of Object.entries(files)) {
  for (const p of list) {
    const path = rel(bucket, p);
    const rec = data.business_files.find((f) => f.path === path);
    must(await db.storage.from(bucket).upload(path, await readFile(p), { contentType: rec?.mime_type ?? "application/octet-stream", upsert: true }), `file ${path}`);
  }
}
console.log("\nRestore done. Everyone (admin included) signs in again with «نسيت الباسورد».");
