"use client";

import { useState, useTransition } from "react";
import { setFavorite } from "@/app/actions/favorites";

type Labels = { add: string; remove: string; limit: string; failed: string };

export function FavoriteButton({ businessId, initial, labels, large = false }: { businessId: string; initial: boolean; labels: Labels; large?: boolean }) {
  const [fav, setFav] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle() {
    const next = !fav;
    setFav(next);
    setError(null);
    start(async () => {
      const res = await setFavorite(businessId, next);
      if (!res.ok) {
        setFav(!next);
        setError(res.error === "limit" ? labels.limit : labels.failed);
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={fav}
        aria-label={fav ? labels.remove : labels.add}
        title={fav ? labels.remove : labels.add}
        className={`inline-flex items-center justify-center gap-2 rounded-full border bg-white font-semibold transition disabled:opacity-70 ${
          fav ? "border-brand text-brand" : "border-line text-ink-muted hover:border-brand hover:text-brand"
        } ${large ? "min-h-11 px-4 text-sm" : "h-10 w-10"}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
          <path d="M12 21s-7.5-4.6-10-9.3C.4 8.5 2.3 4.5 6 4.5c2.1 0 3.4 1.1 4 2.2.6-1.1 1.9-2.2 4-2.2 3.7 0 5.6 4 4 7.2C19.5 16.4 12 21 12 21z" />
        </svg>
        {large && (fav ? labels.remove : labels.add)}
      </button>
      {error && (
        <span role="alert" className="mt-1 max-w-48 text-xs text-red-700">
          {error}
        </span>
      )}
    </span>
  );
}
