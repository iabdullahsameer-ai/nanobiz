import { getMessages } from "@/i18n";

// Shown while a page's data loads (Suspense fallback for every route).
export default function Loading() {
  const t = getMessages();
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6">
      <span className="sr-only">{t.common.loadingPage}</span>
      <div className="h-9 w-56 animate-pulse rounded-xl bg-line" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-line" />
      <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-56 animate-pulse rounded-2xl bg-line/60" />
        ))}
      </div>
    </div>
  );
}
