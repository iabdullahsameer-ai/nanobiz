import type { Metadata } from "next";
import { getMessages } from "@/i18n";

const t = getMessages().how;

export const metadata: Metadata = { title: t.title, description: t.lead };

function Steps({ title, note, steps }: { title: string; note: string; steps: string[] }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6 sm:p-8">
      <h2 className="text-2xl font-bold text-night">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{note}</p>
      <ol className="mt-6 space-y-4">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">
              {(i + 1).toLocaleString("ar-EG")}
            </span>
            <p className="pt-1 leading-relaxed">{s}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-night sm:text-5xl">{t.title}</h1>
      <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-muted">{t.lead}</p>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Steps title={t.sellersTitle} note={t.sellersNote} steps={t.sellers} />
        <Steps title={t.buyersTitle} note={t.buyersNote} steps={t.buyers} />
      </div>

      <section className="mt-12" aria-labelledby="ratings-title">
        <h2 id="ratings-title" className="text-2xl font-bold text-night">
          {t.ratingsTitle}
        </h2>
        <p className="mt-2 text-ink-muted">{t.ratingsLead}</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {t.ratings.map((r) => (
            <li key={r.label} className="rounded-2xl border border-line bg-white p-5">
              <span className="inline-block rounded-full bg-lime px-3 py-1 text-sm font-bold text-ink">
                {r.label}
              </span>
              <p className="mt-3 leading-relaxed">{r.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
