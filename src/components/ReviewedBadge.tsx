/** Shown on every published business: Nano's team reviewed its private documents before approving it. */
export function ReviewedBadge({ label, large = false }: { label: string; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-brand bg-white font-bold text-brand ${large ? "px-4 py-1.5 text-base" : "px-3 py-1 text-xs"}`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className={large ? "h-4 w-4" : "h-3.5 w-3.5"} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8.5l3.2 3L13 4.5" />
      </svg>
      {label}
    </span>
  );
}
