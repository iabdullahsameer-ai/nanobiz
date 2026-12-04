import Link from "next/link";
import { getMessages } from "@/i18n";
import type { ListingRow } from "@/lib/listings";
import { percent } from "@/lib/business";
import { RatingBadge } from "./RatingBadge";
import { ReviewedBadge } from "./ReviewedBadge";
import { FavoriteButton } from "./FavoriteButton";

const money = new Intl.NumberFormat("ar-EG");

export function ListingCard({ item, favorite }: { item: ListingRow; favorite?: boolean }) {
  const t = getMessages();
  const b = t.browse;
  const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand">
      <div className="relative aspect-[4/3] bg-surface">
        {item.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-muted">{b.noPhoto}</div>
        )}
        <div className="absolute start-3 top-3 flex flex-col items-start gap-1.5">
          <RatingBadge label={t.ratings[item.rating]} />
          <ReviewedBadge label={t.reviewed.badge} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h2 className="text-lg font-bold leading-snug">
          {/* the whole card is clickable through this link */}
          <Link href={`/businesses/${item.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {item.title}
          </Link>
        </h2>
        <p className="text-xs text-ink-muted">
          {t.categories[item.category as keyof typeof t.categories]} · {t.governorates[item.governorate as keyof typeof t.governorates]} · {item.area} ·{" "}
          {fill(b.since, { year: item.founded_year })}
        </p>
        <p className="mt-auto pt-2 text-xl font-bold text-night">
          {money.format(item.asking_price_egp)} <span className="text-sm font-medium">{b.egp}</span>
        </p>
        <p className="text-xs font-semibold text-ink-muted">
          {item.sale_type === "partial" ? fill(b.partial, { pct: percent(item.sale_percentage ?? 0) }) : b.full}
        </p>
        {(item.payback_years != null || item.latest_net_profit_egp != null) && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {item.payback_years != null && <span className="rounded-md bg-surface px-2 py-1 font-semibold">{fill(b.paybackShort, { n: money.format(item.payback_years) })}</span>}
            {item.latest_net_profit_egp != null && (
              <span className="rounded-md bg-surface px-2 py-1">{fill(b.profitShort, { year: item.latest_year ?? "", value: money.format(item.latest_net_profit_egp) })}</span>
            )}
          </div>
        )}
      </div>
      {favorite !== undefined && (
        // above the card's link overlay
        <div className="absolute end-3 top-3 z-10">
          <FavoriteButton businessId={item.id} initial={favorite} labels={{ add: t.favorites.add, remove: t.favorites.remove, limit: t.favorites.limit, failed: t.favorites.failed }} />
        </div>
      )}
    </li>
  );
}
