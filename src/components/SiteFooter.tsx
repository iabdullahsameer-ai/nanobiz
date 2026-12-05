import Link from "next/link";
import { MadeBy } from "./MadeBy";
import { getMessages } from "@/i18n";
import { LogoMark } from "./Logo";

export function SiteFooter() {
  const t = getMessages();
  return (
    <footer className="mt-auto border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <LogoMark tone="onLight" className="h-8 w-8" />
            <span className="text-xl font-bold text-night">{t.meta.siteName}</span>
          </div>
          <p className="font-medium">{t.footer.tagline}</p>
          <p className="max-w-sm text-sm text-ink-muted">{t.footer.noPayments}</p>
        </div>
        <nav aria-label={t.footer.linksLabel} className="sm:justify-self-end">
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/" className="text-ink-muted underline-offset-4 hover:text-brand hover:underline">
                {t.nav.home}
              </Link>
            </li>
            <li>
              <Link href="/businesses" className="text-ink-muted underline-offset-4 hover:text-brand hover:underline">
                {t.browse.navLabel}
              </Link>
            </li>
            <li>
              <Link
                href="/how-it-works"
                className="text-ink-muted underline-offset-4 hover:text-brand hover:underline"
              >
                {t.nav.howItWorks}
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-ink-muted underline-offset-4 hover:text-brand hover:underline">
                {t.footer.terms}
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="text-ink-muted underline-offset-4 hover:text-brand hover:underline">
                {t.footer.privacy}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <MadeBy before={t.footer.creditBefore} after={t.footer.creditAfter} className="mx-auto max-w-6xl px-4 py-4 sm:px-6" />
      </div>
    </footer>
  );
}
