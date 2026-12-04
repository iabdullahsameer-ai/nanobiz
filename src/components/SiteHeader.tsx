import Link from "next/link";
import { getMessages } from "@/i18n";
import { LogoMark } from "./Logo";

export function SiteHeader() {
  const t = getMessages();
  return (
    <header className="bg-night text-white">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-lime focus:px-4 focus:py-2 focus:text-ink"
      >
        {t.nav.skipToContent}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label={t.nav.homeLabel} className="flex items-center gap-2 rounded-lg">
          <LogoMark tone="onDark" className="h-9 w-9" />
          <span className="text-2xl font-bold">{t.meta.siteName}</span>
        </Link>
        <nav aria-label={t.nav.mainLabel}>
          <ul className="flex items-center gap-1 text-sm sm:text-base">
            <li>
              <Link
                href="/how-it-works"
                className="rounded-lg px-3 py-2 text-white/90 transition hover:bg-white/10 hover:text-white"
              >
                {t.nav.howItWorks}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
