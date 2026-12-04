// Generates the Arabic RTL auth email templates that Supabase sends through Resend SMTP.
// Run: node scripts/build-auth-email-templates.mjs  (then `npx supabase config push`)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "templates");
mkdirSync(outDir, { recursive: true });

const C = { brand: "#5B2EE5", night: "#2B1A6B", lime: "#C6F432", surface: "#F5F3FF", ink: "#1B1433", muted: "#4F4670", line: "#DDD6F6" };

function layout({ title, intro, button, link, note }) {
  const btn = button
    ? `<tr><td style="padding:8px 32px 8px"><a href="${link}" style="display:inline-block;background:${C.brand};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:12px">${button}</a></td></tr>
<tr><td style="padding:16px 32px 0;font-size:13px;color:${C.muted};line-height:1.7">لو الزرار مش شغال، انسخ الرابط ده وافتحه في المتصفح:<br><a href="${link}" style="color:${C.brand};word-break:break-all" dir="ltr">${link}</a></td></tr>`
    : "";
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:0;background:${C.surface};font-family:'Readex Pro',Tahoma,Arial,sans-serif;color:${C.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.surface};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${C.line};border-radius:16px;overflow:hidden" dir="rtl">
<tr><td style="background:${C.night};padding:20px 32px;text-align:right"><span style="color:#ffffff;font-size:24px;font-weight:700">نانو</span> <span style="color:${C.lime};font-size:18px">&#9670;</span></td></tr>
<tr><td style="padding:28px 32px 8px;text-align:right"><h1 style="margin:0;font-size:22px;color:${C.night}">${title}</h1></td></tr>
<tr><td style="padding:8px 32px 16px;text-align:right;font-size:16px;line-height:1.8">${intro}</td></tr>
${btn}
<tr><td style="padding:24px 32px 28px;text-align:right;font-size:13px;color:${C.muted};line-height:1.7">${note}</td></tr>
<tr><td style="border-top:1px solid ${C.line};padding:16px 32px;text-align:center;font-size:12px;color:${C.muted}">الإيميل ده اتبعت من no-reply@nanobiz.online، ومش بيستقبل ردود.<br><span dir="ltr">Made by EfhamAI &amp; AbdullahSameer</span></td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const confirm = (type) => `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=${type}`;

const templates = {
  "confirmation.html": layout({
    title: "أكّد إيميلك",
    intro: "أهلًا بيك في نانو. فاضل خطوة واحدة: أكّد إن الإيميل ده بتاعك عشان تقدر تدخل حسابك.",
    button: "أكّد الإيميل",
    link: confirm("signup"),
    note: "الرابط ده صالح لمدة ساعة. لو إنت ما عملتش حساب على نانو، تجاهل الإيميل ده ومحدش هيقدر يستخدم الحساب.",
  }),
  "recovery.html": layout({
    title: "اختار باسورد جديد",
    intro: "جالنا طلب نغيّر باسورد حسابك على نانو. اضغط الزرار واختار باسورد جديد.",
    button: "اختار باسورد جديد",
    link: confirm("recovery"),
    note: "الرابط صالح لمدة ساعة ويشتغل مرة واحدة. لو ما طلبتش ده، تجاهل الإيميل والباسورد القديم هيفضل زي ما هو.",
  }),
  "email_change.html": layout({
    title: "أكّد إيميلك الجديد",
    intro: "طلبت تغيّر إيميل حسابك على نانو لـ <span dir=\"ltr\">{{ .NewEmail }}</span>. أكّد التغيير من الزرار.",
    button: "أكّد التغيير",
    link: confirm("email_change"),
    note: "لو ما طلبتش التغيير ده، تجاهل الإيميل وغيّر الباسورد بتاعك فورًا.",
  }),
  "password_changed_notification.html": layout({
    title: "الباسورد اتغيّر",
    intro: "باسورد حسابك على نانو (<span dir=\"ltr\">{{ .Email }}</span>) اتغيّر دلوقتي.",
    note: "لو إنت اللي غيّرته، مش محتاج تعمل حاجة. لو مش إنت، ادخل على nanobiz.online واختار «نسيت الباسورد» فورًا.",
  }),
};

for (const [name, html] of Object.entries(templates)) {
  writeFileSync(join(outDir, name), html, "utf8");
  console.log("wrote", name);
}
