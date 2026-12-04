// Adds nanobiz.online to Resend (once) and prints the DNS records to create at the registrar.
// Run: node --env-file=.env.local scripts/resend-domain.mjs [verify]
import { Resend } from "resend";

const DOMAIN = "nanobiz.online";
const resend = new Resend(process.env.RESEND_API_KEY);

const list = await resend.domains.list();
if (list.error) throw new Error(list.error.message);
let domain = list.data.data.find((d) => d.name === DOMAIN);

if (!domain) {
  const created = await resend.domains.create({ name: DOMAIN, region: "eu-west-1" });
  if (created.error) throw new Error(created.error.message);
  domain = created.data;
  console.log("Domain added to Resend.");
}

if (process.argv[2] === "verify") {
  const v = await resend.domains.verify(domain.id);
  if (v.error) throw new Error(v.error.message);
}

const full = await resend.domains.get(domain.id);
if (full.error) throw new Error(full.error.message);
console.log(`status: ${full.data.status}`);
for (const r of full.data.records) {
  console.log(JSON.stringify({ type: r.type, name: r.name, value: r.value, priority: r.priority, status: r.status }));
}
