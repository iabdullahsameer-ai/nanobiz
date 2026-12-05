"use client";

import ar from "@/i18n/messages/ar.json";
import { MadeBy } from "@/components/MadeBy";
import "./globals.css";

const t = ar.errorPage;

// Replaces the whole document when the root layout itself fails, so it carries its own footer.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="flex min-h-screen flex-col bg-surface text-ink">
        <title>{t.title}</title>
        <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
          <h1 className="text-3xl font-bold text-night">{t.title}</h1>
          <p className="mt-3 text-ink-muted">{t.body}</p>
          <button onClick={() => retry()} className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-brand px-6 font-semibold text-white">
            {t.retry}
          </button>
        </main>
        <MadeBy before={ar.footer.creditBefore} after={ar.footer.creditAfter} className="border-t border-line py-4" />
      </body>
    </html>
  );
}
