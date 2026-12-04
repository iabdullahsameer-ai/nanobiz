import Link from "next/link";
import { getMessages } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { logOut } from "@/app/actions/auth";
import { LogoMark } from "./Logo";

const linkCls = "rounded-lg px-3 py-2 text-white/90 transition hover:bg-white/10 hover:text-white";

export async function SiteHeader() {
  const t = getMessages();
  const user = await getCurrentUser();
  return (
    <header className="bg-night text-white">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-lime focus:px-4 focus:py-2 focus:text-ink"
      >
        {t.nav.skipToContent}
      </a>
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:px-6">
        <Link href="/" aria-label={t.nav.homeLabel} className="flex items-center gap-2 rounded-lg">
          <LogoMark tone="onDark" className="h-9 w-9" />
          <span className="text-2xl font-bold">{t.meta.siteName}</span>
        </Link>
        <nav aria-label={t.nav.mainLabel}>
          <ul className="flex items-center gap-1 text-sm sm:text-base">
            <li>
              <Link href="/businesses" className={linkCls}>
                {t.browse.navLabel}
              </Link>
            </li>
            <li className="hidden lg:block">
              <Link href="/how-it-works" className={linkCls}>
                {t.nav.howItWorks}
              </Link>
            </li>
            {user ? (
              <>
                {user.profile?.is_buyer && (
                  <>
                    <li>
                      <Link href="/requests" className={linkCls}>
                        {t.requests.navLabel}
                      </Link>
                    </li>
                    <li>
                      <Link href="/favorites" className={linkCls}>
                        {t.favorites.navLabel}
                      </Link>
                    </li>
                  </>
                )}
                {user.profile?.is_admin && (
                  <li>
                    <Link href="/admin" className={linkCls}>
                      {t.admin.navLabel}
                    </Link>
                  </li>
                )}
                {user.profile?.is_seller && (
                  <li>
                    <Link href="/seller" className={linkCls}>
                      {t.seller.navLabel}
                    </Link>
                  </li>
                )}
                <li>
                  <Link href="/account" className={linkCls}>
                    {t.authNav.account}
                  </Link>
                </li>
                <li>
                  <form action={logOut}>
                    <button type="submit" className={linkCls}>
                      {t.authNav.logout}
                    </button>
                  </form>
                </li>
              </>
            ) : (
              <>
                <li>
                  <Link href="/login" className={linkCls}>
                    {t.authNav.login}
                  </Link>
                </li>
                <li>
                  <Link href="/signup" className="rounded-lg bg-lime px-3 py-2 font-semibold text-ink transition hover:bg-lime/90">
                    {t.authNav.signup}
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
