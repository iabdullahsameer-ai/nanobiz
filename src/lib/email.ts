import "server-only";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";

// ───────── templates ─────────
const C = { brand: "#5B2EE5", night: "#2B1A6B", lime: "#C6F432", surface: "#F5F3FF", ink: "#1B1433", muted: "#4F4670", line: "#DDD6F6" };

/** Every value coming from users goes through this before it touches HTML. */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

type Block = { label: string; value: string; highlight?: boolean };

function layout(o: { title: string; intro: string; blocks?: Block[]; button?: string; link?: string; note: string }) {
  const e = getMessages().emails;
  const blocks = (o.blocks ?? [])
    .map(
      (b) => `<tr><td style="padding:6px 32px"><div style="border:1px solid ${C.line};border-radius:12px;padding:12px 16px;background:${b.highlight ? C.lime : C.surface}">
<div style="font-size:12px;color:${b.highlight ? C.ink : C.muted};margin-bottom:4px">${esc(b.label)}</div>
<div style="font-size:16px;font-weight:700;color:${C.ink};line-height:1.7;white-space:pre-wrap">${esc(b.value)}</div></div></td></tr>`,
    )
    .join("\n");
  const btn =
    o.button && o.link
      ? `<tr><td style="padding:16px 32px 8px"><a href="${esc(o.link)}" style="display:inline-block;background:${C.brand};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:12px">${esc(o.button)}</a></td></tr>
<tr><td style="padding:12px 32px 0;font-size:13px;color:${C.muted};line-height:1.7">${esc(e.linkFallback)}<br><a href="${esc(o.link)}" style="color:${C.brand};word-break:break-all" dir="ltr">${esc(o.link)}</a></td></tr>`
      : "";
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${C.surface};font-family:'Readex Pro',Tahoma,Arial,sans-serif;color:${C.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.surface};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${C.line};border-radius:16px;overflow:hidden" dir="rtl">
<tr><td style="background:${C.night};padding:20px 32px;text-align:right"><span style="color:#ffffff;font-size:24px;font-weight:700">نانو</span> <span style="color:${C.lime};font-size:18px">&#9670;</span></td></tr>
<tr><td style="padding:28px 32px 8px;text-align:right"><h1 style="margin:0;font-size:22px;color:${C.night}">${esc(o.title)}</h1></td></tr>
<tr><td style="padding:8px 32px 12px;text-align:right;font-size:16px;line-height:1.8">${esc(o.intro)}</td></tr>
${blocks}
${btn}
<tr><td style="padding:24px 32px 28px;text-align:right;font-size:13px;color:${C.muted};line-height:1.7">${esc(o.note)}</td></tr>
<tr><td style="border-top:1px solid ${C.line};padding:16px 32px;text-align:center;font-size:12px;color:${C.muted}">${esc(e.footer)}<br><span dir="ltr">Made by EfhamAI &amp; AbdullahSameer</span></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function plain(o: { title: string; intro: string; blocks?: Block[]; link?: string; note: string }) {
  const e = getMessages().emails;
  return [o.title, "", o.intro, "", ...(o.blocks ?? []).map((b) => `${b.label}: ${b.value}`), "", o.link ?? "", "", o.note, "", e.footer, "Made by EfhamAI & AbdullahSameer"]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

export type RenderedEmail = { subject: string; html: string; text: string };

function render(subject: string, o: Parameters<typeof layout>[0]): RenderedEmail {
  return { subject, html: layout(o), text: plain(o) };
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

export function businessApprovedEmail(p: { name: string; title: string; rating: string; reason: string; link: string }) {
  const e = getMessages().emails.approved;
  return render(fill(e.subject, { title: p.title }), {
    title: e.title,
    intro: fill(e.intro, { name: p.name, title: p.title }),
    blocks: [
      { label: e.ratingLabel, value: p.rating, highlight: true },
      { label: e.reasonLabel, value: p.reason },
    ],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

export function businessRejectedEmail(p: { name: string; title: string; reason: string; link: string }) {
  const e = getMessages().emails.rejected;
  return render(fill(e.subject, { title: p.title }), {
    title: e.title,
    intro: fill(e.intro, { name: p.name, title: p.title }),
    blocks: [{ label: e.reasonLabel, value: p.reason }],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

export function requestAdminEmail(p: { buyerName: string; country: string; title: string; method: string; contact: string; email: string; phone: string; message: string; link: string }) {
  const e = getMessages().emails.requestAdmin;
  return render(fill(e.subject, { title: p.title }), {
    title: e.title,
    intro: fill(e.intro, { name: p.buyerName, country: p.country, title: p.title }),
    blocks: [
      { label: fill(e.contactLabel, { method: p.method }), value: p.contact, highlight: true },
      { label: e.emailLabel, value: p.email },
      ...(p.phone ? [{ label: e.phoneLabel, value: p.phone }] : []),
      { label: e.messageLabel, value: p.message },
    ],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

export function requestBuyerEmail(p: { name: string; title: string; method: string; contact: string; message: string; link: string }) {
  const e = getMessages().emails.requestBuyer;
  return render(fill(e.subject, { title: p.title }), {
    title: e.title,
    intro: fill(e.intro, { name: p.name, title: p.title }),
    blocks: [
      { label: fill(e.contactLabel, { method: p.method }), value: p.contact, highlight: true },
      { label: e.messageLabel, value: p.message },
    ],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

/** For the seller: the buyer's country and message only, never their name or contact details. */
export function requestSellerEmail(p: { name: string; title: string; country: string; message: string; link: string }) {
  const e = getMessages().emails.requestSeller;
  return render(fill(e.subject, { title: p.title }), {
    title: e.title,
    intro: fill(e.intro, { name: p.name, country: p.country, title: p.title }),
    blocks: [{ label: e.messageLabel, value: p.message }],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

export function accountDeletionAdminEmail(p: { name: string; email: string; link: string }) {
  const e = getMessages().emails.deletion;
  return render(fill(e.subject, { name: p.name }), {
    title: e.title,
    intro: fill(e.intro, { name: p.name }),
    blocks: [{ label: e.emailLabel, value: p.email }],
    button: e.button,
    link: p.link,
    note: e.note,
  });
}

// ───────── sending with a log ─────────
const FROM = "نانو <no-reply@nanobiz.online>";
const TRIES = 2;

type LogRow = { id: string; to_email: string; subject: string; html: string; text_body: string; reply_to: string | null; attempts: number };

async function callResend(row: LogRow, attempt: number) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `nano-${row.id}-${attempt}`,
    },
    body: JSON.stringify({
      from: FROM,
      to: [row.to_email],
      subject: row.subject,
      html: row.html,
      text: row.text_body,
      ...(row.reply_to ? { reply_to: row.reply_to } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok || !body.id) throw new Error(`${res.status} ${body.name ?? ""} ${body.message ?? ""}`.trim().slice(0, 500));
  return body.id;
}

/** Tries to send a logged email (a couple of quick attempts). Never throws. */
export async function deliverLoggedEmail(id: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: row } = await admin.from("email_log").select("id, to_email, subject, html, text_body, reply_to, attempts, status").eq("id", id).maybeSingle();
  if (!row || row.status === "sent") return row?.status === "sent";

  let attempts = row.attempts as number;
  let lastError = "";
  for (let i = 0; i < TRIES; i++) {
    attempts += 1;
    try {
      const providerId = await callResend(row as LogRow, attempts);
      await admin.from("email_log").update({ status: "sent", attempts, provider_id: providerId, last_error: null, sent_at: new Date().toISOString() }).eq("id", id);
      return true;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (i < TRIES - 1) await new Promise((r) => setTimeout(r, 800));
    }
  }
  console.error("email failed", id, lastError);
  await admin.from("email_log").update({ status: "failed", attempts, last_error: lastError }).eq("id", id);
  return false;
}

/**
 * Records the email first, then sends it. A failed send stays in the log (status "failed")
 * for the admin to retry; it never undoes the action that triggered it.
 */
export async function sendLoggedEmail(
  kind: string,
  to: string,
  email: RenderedEmail,
  businessId?: string,
  opts: { requestId?: string } = {},
): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("email_log")
    .insert({ kind, to_email: to, subject: email.subject, html: email.html, text_body: email.text, reply_to: env.adminEmail, business_id: businessId ?? null, request_id: opts.requestId ?? null })
    .select("id")
    .single();
  if (error || !data) {
    console.error("email log insert failed", error?.code, error?.message);
    return false;
  }
  return deliverLoggedEmail(data.id);
}
