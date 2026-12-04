import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { getMyBusiness, isEditable, requireSeller } from "@/lib/seller";
import { RatingBadge } from "@/components/RatingBadge";
import { withdrawBusiness } from "@/app/actions/business";
import { FILE_KINDS, type BusinessStatus } from "@/lib/business";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert } from "@/components/ui";
import { BusinessForm, type FormValues } from "./BusinessForm";
import { FileSection } from "./FileSection";

const t = getMessages();
export const metadata: Metadata = { title: t.form.editTitle, robots: { index: false } };

const str = (v: unknown) => (v == null ? "" : String(v));

export default async function SellerBusinessPage({ params, searchParams }: PageProps<"/seller/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireSeller(`/seller/${id}`);
  const loaded = await getMyBusiness(id, user.id);
  if (!loaded) notFound();

  const { business: b, financials, assets, files, counts } = loaded;
  const status = b.status as BusinessStatus;
  const editable = isEditable(status);
  const approved = status === "approved";
  const s = t.seller;

  const initial: FormValues = {
    title: str(b.title), category: str(b.category), description: str(b.description), governorate: str(b.governorate),
    area: str(b.area), address: str(b.address), map_url: str(b.map_url), founded_year: str(b.founded_year),
    employees: str(b.employees), asking_price_egp: str(b.asking_price_egp), sale_type: str(b.sale_type),
    sale_percentage: str(b.sale_percentage), sale_reason: str(b.sale_reason), premises_type: str(b.premises_type),
    monthly_rent_egp: str(b.monthly_rent_egp), lease_months_remaining: str(b.lease_months_remaining),
    transferred_debts_egp: str(b.transferred_debts_egp), owner_operated: b.owner_operated ?? null,
    manager_salary_egp: str(b.manager_salary_egp), social_links: b.social_links ?? [],
    details_visible_to: b.details_visible_to ?? "admin",
    financials: financials.length
      ? financials.map((f) => ({ year: str(f.year), revenue_egp: str(f.revenue_egp), expenses_egp: str(f.expenses_egp), net_profit_egp: str(f.net_profit_egp) }))
      : [new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((y) => ({ year: String(y), revenue_egp: "", expenses_egp: "", net_profit_egp: "" })),
    assets: assets.map((a) => ({ name: str(a.name), description: str(a.description), estimated_value_egp: str(a.estimated_value_egp) })),
  };

  const fileSections = (
    <div className="space-y-3">
      {FILE_KINDS.map((k) => (
        <FileSection
          key={k}
          businessId={b.id}
          kind={k}
          files={files.filter((f) => f.kind === k)}
          editable={editable}
          fm={t.form.files}
          note={approved && k !== "photo" ? s.docsReviewNote : undefined}
        />
      ))}
    </div>
  );

  const statusText = { draft: s.statusDraft, pending_review: s.statusPending, approved: s.statusApproved, rejected: s.statusRejected }[status];

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/seller" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">← {s.back}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-night sm:text-3xl">{b.title ?? s.untitled}</h1>
        <StatusBadge status={status} label={t.status[status]} />
      </div>
      {sp.changed === "review" && status === "pending_review" && <Alert tone="success">{t.form.changesToReview}</Alert>}
      <Alert tone={status === "rejected" ? "error" : "info"}>
        {statusText}
        {status === "rejected" && b.rejection_reason && (
          <span className="mt-1 block font-semibold whitespace-pre-wrap">{s.rejectedReason}: {b.rejection_reason}</span>
        )}
      </Alert>

      {approved && b.rating && (
        <section className="rounded-2xl border border-lime bg-white p-5">
          <h2 className="text-sm font-semibold text-ink-muted">{s.ratingTitle}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <RatingBadge label={t.ratings[b.rating]} large />
            {b.rating_reason && <p className="text-sm">{b.rating_reason}</p>}
          </div>
        </section>
      )}
      {approved && (
        <Link href={`/businesses/${b.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand bg-white px-5 text-sm font-semibold text-brand hover:bg-surface">
          {s.publicPage}
        </Link>
      )}
      {approved && <Alert tone="info">{s.approvedEditNote}</Alert>}

      {editable ? (
        <BusinessForm
          id={b.id}
          initial={initial}
          counts={counts}
          t={{ form: t.form, categories: t.categories, governorates: t.governorates, loading: t.common.loading }}
          files={fileSections}
          mode={approved ? "approved" : "draft"}
        />
      ) : (
        <>
          {status === "pending_review" && (
            <form action={withdrawBusiness}>
              <input type="hidden" name="id" value={b.id} />
              <button className="inline-flex min-h-11 items-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand hover:bg-surface">{s.withdraw}</button>
            </form>
          )}
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="mb-3 text-lg font-bold">{t.form.sectionFiles}</h2>
            {fileSections}
          </section>
        </>
      )}
    </div>
  );
}
