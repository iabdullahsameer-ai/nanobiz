import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui";
import { getMessages } from "@/i18n";
import { requireUser } from "@/lib/auth";
import { countryName } from "@/lib/countries";
import { PasswordForm, ProfileForm } from "./AccountForms";

const t = getMessages();
export const metadata: Metadata = { title: t.account.title, robots: { index: false } };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser("/account");
  const sp = await searchParams;
  const m = t.account;
  const p = user.profile;

  const roles = [
    p?.is_admin && m.roleAdmin,
    p?.is_seller && m.roleSeller,
    p?.is_buyer && m.roleBuyer,
  ].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold text-night">{m.title}</h1>

      {sp.confirmed === "1" && <Alert tone="success">{m.confirmed}</Alert>}
      {sp.password === "changed" && <Alert tone="success">{m.passwordChanged}</Alert>}

      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-lg font-bold">{m.rolesTitle}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {roles.map((r) => (
            <li key={r} className="rounded-full bg-lime px-3 py-1 text-sm font-bold text-ink">
              {r}
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">{m.email}</dt>
            <dd dir="ltr" className="text-end font-medium sm:text-start">
              {user.email}
            </dd>
          </div>
          {p && (
            <div>
              <dt className="text-ink-muted">{m.country}</dt>
              <dd className="font-medium">{countryName(p.country)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-4 text-xs text-ink-muted">{m.rolesNote}</p>
      </section>

      {p && !p.is_admin && (
        <section className="rounded-2xl border border-line bg-white p-6">
          <h2 className="mb-4 text-lg font-bold">{m.profileTitle}</h2>
          <ProfileForm m={m} pending={t.common.loading} fullName={p.full_name} phone={p.phone ?? ""} />
        </section>
      )}

      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="mb-4 text-lg font-bold">{m.passwordTitle}</h2>
        <PasswordForm m={m} pending={t.common.loading} hint={t.auth.signup.passwordHint} show={t.common.show} hide={t.common.hide} />
      </section>

      <section className="rounded-2xl border border-dashed border-line p-6">
        <h2 className="text-lg font-bold">{m.nextStepsTitle}</h2>
        <p className="mt-2 text-ink-muted">{m.nextSteps}</p>
        {p?.is_seller && (
          <Link href="/seller" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">
            {m.sellerCta}
          </Link>
        )}
      </section>
    </div>
  );
}
