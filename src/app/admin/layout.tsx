import Link from "next/link";
import { getMessages } from "@/i18n";
import { requireAdmin } from "@/lib/admin";

// Every admin page also checks the role itself: layouts don't re-run on client navigation.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  const a = getMessages().admin;
  const links = [
    { href: "/admin", label: a.navSummary },
    { href: "/admin/review", label: a.navReview },
    { href: "/admin/businesses", label: a.navAll },
    { href: "/admin/requests", label: a.navRequests },
    { href: "/admin/users", label: a.navUsers },
    { href: "/admin/emails", label: a.navEmails },
  ] as const;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <nav aria-label={a.areaLabel} className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-2 whitespace-nowrap">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-flex min-h-11 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-night hover:border-brand">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}
