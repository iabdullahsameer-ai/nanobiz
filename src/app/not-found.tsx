import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";

const t = getMessages().notFound;

export const metadata: Metadata = { title: t.title };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <p dir="ltr" className="rounded-full bg-lime px-4 py-1 text-lg font-bold text-ink">
        {t.code}
      </p>
      <h1 className="mt-6 text-3xl font-bold text-night">{t.title}</h1>
      <p className="mt-3 text-ink-muted">{t.body}</p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white transition hover:bg-brand-hover"
      >
        {t.back}
      </Link>
    </div>
  );
}
