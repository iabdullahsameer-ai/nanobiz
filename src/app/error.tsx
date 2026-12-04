"use client";

import { useEffect } from "react";
import Link from "next/link";
import ar from "@/i18n/messages/ar.json";

const t = ar.errorPage;

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // server errors only carry a short id (no details reach the browser)
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <p className="rounded-full bg-lime px-4 py-1 text-lg font-bold text-ink">500</p>
      <h1 className="mt-6 text-3xl font-bold text-night">{t.title}</h1>
      <p className="mt-3 text-ink-muted">{t.body}</p>
      {digest && (
        <p className="mt-3 text-xs text-ink-muted">
          {t.code}: <span dir="ltr">{digest}</span>
        </p>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={() => retry()} className="inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-hover">
          {t.retry}
        </button>
        <Link href="/" className="inline-flex min-h-12 items-center rounded-xl border border-brand px-6 font-semibold text-brand hover:bg-surface">
          {t.home}
        </Link>
      </div>
    </div>
  );
}
