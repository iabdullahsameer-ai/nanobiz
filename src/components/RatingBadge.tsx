/** Nano's price rating: lime with dark text, per the brand. */
export function RatingBadge({ label, large = false }: { label: string; large?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-lime font-bold text-ink ${large ? "px-4 py-1.5 text-base" : "px-3 py-1 text-xs"}`}>
      <span aria-hidden>◆</span>
      {label}
    </span>
  );
}
