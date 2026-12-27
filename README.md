# نانو (Nano)

منصة لبيع وشراء بيزنس قائم في مصر: https://www.nanobiz.online

البايع بيعرض البيزنس، وفريق نانو بيراجع المستندات ويقيّم السعر قبل النشر، والمشتري (من أي دولة) بيتصفح ويبعت طلب شراء. مفيش دفع أونلاين ولا شات: فريق نانو بيكمّل البيعة برة الموقع.

## التقنيات

| الجزء | الخدمة |
| --- | --- |
| الموقع | Next.js 16 (App Router) + TypeScript + Tailwind CSS، على Vercel (Hobby) |
| الحسابات والبيانات والملفات | Supabase (Auth + Postgres + Storage)، المنطقة eu-west-1 |
| الإيميلات | Resend، من `no-reply@nanobiz.online`، وإيميلات الحساب عن طريق Supabase بـ SMTP من Resend |
| الدومين و DNS | nanobiz.online على Vercel DNS (SPF + DKIM + DMARC) |

## تنظيم الكود

- `src/app`: الصفحات. `actions/`: كل الـ server actions، وكل واحدة بتتأكد من الصلاحية بنفسها.
- `src/lib`: القراءة من قاعدة البيانات (`listings`, `requests`, `admin`, `seller`)، والإيميلات (`email.ts`)، وحد المحاولات (`rate-limit.ts`).
- `src/i18n/messages/ar.json`: كل النصوص. عشان تضيف الإنجليزي اعمل `en.json` بنفس المفاتيح.
- `supabase/migrations`: كل جداول قاعدة البيانات وقواعد الصلاحيات (RLS). أي تغيير في قاعدة البيانات بيتعمل بـ migration جديدة.
- ألوان البراند في `src/app/globals.css`، واللوجو في `src/components/Logo.tsx`.

## الصلاحيات والأمان

- كل صلاحية متطبقة في قاعدة البيانات (RLS وصلاحيات الأعمدة والـ views والدوال)، مش بإخفاء أزرار بس.
- الزوار والمشترين بيقروا البيزنس المقبول بس، عن طريق views: `listings` (للكل)، و`listings_full`/`listing_financials`/`listing_assets` (للمشترين)، و`listing_contacts` (حسب اختيار البايع)، و`seller_requests` (البايع بيشوف دولة المشتري ورسالته بس).
- المستندات في bucket خاص، وبتتفتح بروابط مؤقتة لصاحبها وللأدمن بس.
- فيه حد للمحاولات على الدخول والتسجيل والإيميلات وطلبات الشراء، ومعاه Content-Security-Policy وheaders أمان في `next.config.ts`.
- اختبارات الصلاحيات: `npm run test:rls`. بتعمل حسابات تجربة وتمسحها في الآخر، ولازم كلها تنجح قبل أي نشر.

## الأسرار

ممنوع رفع أي ملف `.env*` على GitHub. الأسرار في `.env.local` على جهازك، وفي Vercel: Settings ← Environment Variables.

| المتغير | فين بيتستخدم |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | الموقع والمتصفح |
| `SUPABASE_SECRET_KEY` | السيرفر بس (إيميلات، حد المحاولات، أدوات الأدمن) |
| `RESEND_API_KEY`, `ADMIN_EMAIL`, `RATE_LIMIT_SALT`, `NEXT_PUBLIC_SITE_URL` | السيرفر |
| `SUPABASE_ACCESS_TOKEN`, `VERCEL_TOKEN` | جهازك بس (السكربتات والنشر) |

## التشغيل محليًا

```bash
npm install
npm run dev
```

## الأوامر

| الأمر | بيعمل إيه |
| --- | --- |
| `npm run build` | يبني الموقع (Vercel بيعمله لوحده مع كل push على main) |
| `npm run test:rls` | اختبارات الصلاحيات على قاعدة البيانات الحقيقية |
| `npm run admin:create` | يعمل حساب الأدمن من `ADMIN_EMAIL` (مفيش طريقة تانية) |
| `npm run backup` | نسخة احتياطية على جهازك |
| `npm run restore -- "<فولدر>"` | يفحص نسخة احتياطية (ومع `--apply` يرجّعها لمشروع جديد) |
| `npx supabase db push --remote --yes` | يطبّق الـ migrations الجديدة (محتاج `SUPABASE_ACCESS_TOKEN`) |

## النسخ الاحتياطي

خطة Supabase المجانية مفيهاش نسخ احتياطية، فبنعمل النسخ على جهازك. يفضّل مرة كل أسبوع:

1. افتح PowerShell في فولدر المشروع.
2. اكتب `npm run backup`.
3. النسخة بتتحفظ في `Documents\nano-backups\<التاريخ>`. فيها كل الجداول، والحسابات من غير باسوردات، وكل الملفات والمستندات.

الفولدر ده فيه بيانات شخصية ومستندات خاصة: متبعتهوش لحد ومترفعهوش على أي مكان.

**الاسترجاع** (لو المشروع ضاع، على مشروع Supabase جديد وفاضي):

1. اعمل مشروع Supabase جديد، وحط مفاتيحه في `.env.local`.
2. طبّق الجداول: `npx supabase link` على المشروع الجديد، وبعدين `npx supabase db push`.
3. افحص النسخة: `npm run restore -- "<فولدر النسخة>"`.
4. رجّعها: `npm run restore -- "<فولدر النسخة>" --apply`. الأمر بيرفض يشتغل لو المشروع فيه أي حساب، عشان ميكتبش فوق الموقع الحقيقي بالغلط.
5. حدّث المفاتيح في Vercel، وظبط SMTP وقوالب الإيميلات في Supabase زي المشروع القديم.
6. كل الناس (الأدمن كمان) بيدخلوا تاني بـ «نسيت الباسورد»، لأن الباسوردات مش بتتحفظ في النسخة.

## إبقاء قاعدة البيانات شغالة

خطة Supabase المجانية بتوقّف المشروع مؤقتًا لو عدّى أسبوع تقريبًا من غير استخدام كفاية. عشان كده Vercel Cron بينادي `/api/keep-alive` 3 مرات في اليوم (`vercel.json`). ده بيقلل الاحتمال ومش ضمان: لو جالك إيميل من Supabase إن المشروع هيتوقف، افتح المشروع من الـ dashboard.

## الإطلاق: حاجات لسه مفتوحة

- مفتاح Resend: استخدم مفتاح «Sending access» بس للدومين ده.
- DMARC: شدّه من `p=none` لـ `p=quarantine` بعد أسبوعين من غير مشاكل في الإيميلات.
- توكن Supabase وتوكن Vercel الشخصيين بينتهوا حوالي 2027-01-03. جدّدهم قبل كده.
- خاصية رفض الباسوردات المسرّبة (HaveIBeenPwned) محتاجة خطة Supabase Pro.

---

Made by EfhamAI & AbdullahSameer
