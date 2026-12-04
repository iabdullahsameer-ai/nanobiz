"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signUp, type FormState } from "@/app/actions/auth";
import { Alert, Field, PasswordField, SubmitButton } from "@/components/ui";
import type { Messages } from "@/i18n";

type Props = {
  m: Messages["auth"]["signup"];
  common: Messages["common"];
  countries: { code: string; name: string; dial: string }[];
};

const initial: FormState = { status: "idle" };

export function SignupForm({ m, common, countries }: Props) {
  const [state, action] = useActionState(signUp, initial);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const [country, setCountry] = useState(v.country || "EG");
  const [role, setRole] = useState(v.role || "");
  const canSell = country === "EG";
  const dial = countries.find((c) => c.code === country)?.dial ?? "";

  const roles = [
    { value: "buyer", label: m.roleBuyer, sell: false },
    { value: "seller", label: m.roleSeller, sell: true },
    { value: "both", label: m.roleBoth, sell: true },
  ];

  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}

      <Field label={m.fullName} name="fullName" autoComplete="name" required defaultValue={v.fullName} error={e.fullName} />
      <Field label={m.email} name="email" type="email" autoComplete="email" inputMode="email" required dirLtr defaultValue={v.email} error={e.email} />
      <PasswordField label={m.password} name="password" autoComplete="new-password" required hint={m.passwordHint} error={e.password} showLabel={common.show} hideLabel={common.hide} />
      <PasswordField label={m.confirmPassword} name="confirmPassword" autoComplete="new-password" required error={e.confirmPassword} showLabel={common.show} hideLabel={common.hide} />

      <div>
        <label htmlFor="country" className="mb-1.5 block text-sm font-semibold">
          {m.country}
        </label>
        <select
          id="country"
          name="country"
          defaultValue={v.country || "EG"}
          key={`country-${v.country ?? ""}`}
          onChange={(ev) => {
            setCountry(ev.target.value);
            if (ev.target.value !== "EG" && role !== "buyer") {
              setRole("");
              ev.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="role"]').forEach((r) => (r.checked = false));
            }
          }}
          className={`block min-h-12 w-full rounded-xl border bg-white px-4 text-base ${e.country ? "border-red-400" : "border-line"}`}
          autoComplete="country"
        >
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        {e.country && <p className="mt-1.5 text-sm text-red-700">{e.country}</p>}
      </div>

      <Field
        label={`${m.phone} (${dial})`}
        name="phone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        required
        dirLtr
        defaultValue={v.phone}
        hint={m.phoneHint}
        error={e.phone}
      />

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{m.role}</legend>
        <p className="mb-3 text-xs text-ink-muted">{m.roleHint}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {roles.map((r) => {
            const disabled = r.sell && !canSell;
            return (
              <label
                key={r.value}
                className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-medium transition has-[:checked]:border-brand has-[:checked]:bg-surface ${
                  disabled ? "cursor-not-allowed opacity-50" : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  defaultChecked={v.role === r.value}
                  onChange={() => setRole(r.value)}
                  disabled={disabled}
                  className="accent-brand"
                />
                {r.label}
              </label>
            );
          })}
        </div>
        {!canSell && <p className="mt-2 text-xs text-ink-muted">{m.sellerNote}</p>}
        {e.role && <p className="mt-2 text-sm text-red-700">{e.role}</p>}
      </fieldset>

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
          <input type="checkbox" name="terms" defaultChecked={v.terms === "on"} className="mt-1 h-5 w-5 shrink-0 accent-[#5B2EE5]" aria-invalid={e.terms ? true : undefined} />
          <span>
            {m.termsBefore}{" "}
            <Link href="/terms" target="_blank" className="font-semibold text-brand underline underline-offset-4">{m.termsLink}</Link>{" "}
            {m.termsAnd}{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-brand underline underline-offset-4">{m.privacyLink}</Link>
            {m.termsAfter}
          </span>
        </label>
        {e.terms && <p className="mt-2 text-sm text-red-700">{e.terms}</p>}
      </div>

      <SubmitButton pendingLabel={common.loading}>{m.submit}</SubmitButton>

      <p className="text-center text-sm text-ink-muted">
        {m.haveAccount}{" "}
        <Link href="/login" className="font-semibold text-brand underline-offset-4 hover:underline">
          {m.loginLink}
        </Link>
      </p>
    </form>
  );
}
