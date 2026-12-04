import Link from "next/link";
import { getMessages } from "@/i18n";

export default function HomePage() {
  const t = getMessages().home;
  return (
    <>
      <section className="bg-night text-white">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
          <p className="mb-4 inline-block rounded-full bg-lime px-3 py-1 text-sm font-semibold text-ink">
            {t.eyebrow}
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">{t.title}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">{t.lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/businesses"
              className="inline-flex min-h-12 items-center rounded-xl bg-lime px-6 font-semibold text-ink transition hover:bg-lime/90"
            >
              {t.ctaBrowse}
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white transition hover:bg-brand-hover"
            >
              {t.ctaSignup}
            </Link>
            <Link
              href="/how-it-works"
              className="inline-flex min-h-12 items-center rounded-xl border border-white/40 px-6 font-semibold text-white transition hover:bg-white/10"
            >
              {t.ctaHow}
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p
          role="status"
          className="-mt-6 rounded-xl border border-line bg-white px-5 py-4 text-sm font-medium shadow-sm sm:text-base"
        >
          {t.status}
        </p>
      </div>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-labelledby="points-title">
        <h2 id="points-title" className="text-2xl font-bold text-night sm:text-3xl">
          {t.pointsTitle}
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          {t.points.map((p) => (
            <li key={p.title} className="rounded-2xl border border-line bg-white p-6">
              <span aria-hidden className="mb-4 block h-2 w-10 rounded-full bg-lime" />
              <h3 className="text-lg font-bold">{p.title}</h3>
              <p className="mt-2 leading-relaxed text-ink-muted">{p.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
