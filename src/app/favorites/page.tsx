import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n";
import { requireUser } from "@/lib/auth";
import { listFavorites } from "@/lib/listings";
import { ListingCard } from "@/components/ListingCard";
import { AuthCard } from "@/components/AuthCard";

const t = getMessages();
export const metadata: Metadata = { title: t.favorites.title, robots: { index: false } };

export default async function FavoritesPage() {
  const user = await requireUser("/favorites");
  const fv = t.favorites;

  if (!user.profile?.is_buyer) {
    return (
      <AuthCard title={fv.title} lead={fv.buyersOnly}>
        <Link href="/businesses" className="font-semibold text-brand underline-offset-4 hover:underline">{fv.browse}</Link>
      </AuthCard>
    );
  }

  const { items, hidden } = await listFavorites(user);
  const money = new Intl.NumberFormat("ar-EG");

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <h1 className="text-3xl font-bold text-night">{fv.title}</h1>
        <p className="mt-2 text-ink-muted">{fv.lead}</p>
      </div>
      {hidden > 0 && <p className="rounded-xl bg-surface px-4 py-3 text-sm">{fv.hidden.replace("{n}", money.format(hidden))}</p>}
      {items.length === 0 ? (
        <div className="space-y-4 rounded-2xl border border-dashed border-line p-10 text-center text-ink-muted">
          <p>{fv.empty}</p>
          <Link href="/businesses" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">{fv.browse}</Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ListingCard key={item.id} item={item} favorite />
          ))}
        </ul>
      )}
    </div>
  );
}
