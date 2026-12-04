// Full backup of Nano's data to this computer: every table row, every account (without passwords)
// and every uploaded file. Nothing leaves this machine except the download itself.
//
//   npm run backup                      → Documents\nano-backups\<date-time>\
//   npm run backup -- D:\my-backups     → D:\my-backups\<date-time>\
//
// The database structure is not included: it lives in supabase/migrations (in Git).
// Restore: see scripts/restore.mjs and the README.
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// in dependency order (restore inserts them in this order)
export const TABLES = ["profiles", "businesses", "business_financials", "business_assets", "business_files", "favorites", "purchase_requests", "email_log"];
const BUCKETS = ["business-docs", "business-photos"];

const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
const root = join(process.argv[2] || join(homedir(), "Documents", "nano-backups"), stamp);

// a stable order so paging never skips or repeats rows
const ORDER = { business_financials: ["business_id", "year"], business_assets: ["id"] };

async function allRows(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let q = admin.from(table).select("*");
    for (const col of ORDER[table] ?? ["created_at", "id"].filter((c) => !(table === "favorites" && c === "id"))) q = q.order(col);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function allUsers() {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users.map((u) => ({
      id: u.id, email: u.email, email_confirmed_at: u.email_confirmed_at, created_at: u.created_at,
      user_metadata: u.user_metadata, banned_until: u.banned_until ?? null,
    })));
    if (data.users.length < 1000) return users;
  }
}

async function listFolder(bucket, prefix) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const o of data) {
      const path = prefix ? `${prefix}/${o.name}` : o.name;
      if (o.id === null) out.push(...(await listFolder(bucket, path))); // a folder
      else out.push(path);
    }
    if (data.length < 1000) return out;
  }
}

await mkdir(join(root, "db"), { recursive: true });
const summary = { created_at: new Date().toISOString(), project: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host, tables: {}, users: 0, files: {} };

for (const t of TABLES) {
  const rows = await allRows(t);
  await writeFile(join(root, "db", `${t}.json`), JSON.stringify(rows, null, 1));
  summary.tables[t] = rows.length;
}
const users = await allUsers();
await writeFile(join(root, "db", "auth_users.json"), JSON.stringify(users, null, 1));
summary.users = users.length;

for (const bucket of BUCKETS) {
  const paths = await listFolder(bucket, "");
  for (const p of paths) {
    const { data, error } = await admin.storage.from(bucket).download(p);
    if (error) throw new Error(`${bucket}/${p}: ${error.message}`);
    const file = join(root, "files", bucket, ...p.split("/"));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await data.arrayBuffer()));
  }
  summary.files[bucket] = paths.length;
}

await writeFile(join(root, "summary.json"), JSON.stringify(summary, null, 1));
console.log(`Backup done: ${root}`);
console.log(`  accounts: ${summary.users}`);
for (const [t, n] of Object.entries(summary.tables)) console.log(`  ${t}: ${n}`);
for (const [b, n] of Object.entries(summary.files)) console.log(`  files in ${b}: ${n}`);
console.log("Keep this folder private: it holds personal data and private documents.");
