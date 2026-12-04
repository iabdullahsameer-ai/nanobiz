"use client";

import { useActionState } from "react";
import Link from "next/link";
import { logIn, type FormState } from "@/app/actions/auth";
import { Alert, Field, PasswordField, SubmitButton } from "@/components/ui";
import { ResendConfirmForm } from "@/components/ResendConfirmForm";
import type { Messages } from "@/i18n";

type Props = { m: Messages["auth"]["login"]; common: Messages["common"]; next: string };

export function LoginForm({ m, common, next }: Props) {
  const [state, action] = useActionState(logIn, { status: "idle" } as FormState);
  const e = state.fieldErrors ?? {};
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="next" value={next} />
        <Field label={m.email} name="email" type="email" autoComplete="email" inputMode="email" required dirLtr defaultValue={state.values?.email} error={e.email} />
        <PasswordField label={m.password} name="password" autoComplete="current-password" required error={e.password} showLabel={common.show} hideLabel={common.hide} />
        <div className="text-start">
          <Link href="/forgot-password" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {m.forgot}
          </Link>
        </div>
        <SubmitButton pendingLabel={common.loading}>{m.submit}</SubmitButton>
      </form>

      {state.showResend && <ResendConfirmForm label={m.resendConfirm} pendingLabel={common.loading} />}

      <p className="text-center text-sm text-ink-muted">
        {m.noAccount}{" "}
        <Link href="/signup" className="font-semibold text-brand underline-offset-4 hover:underline">
          {m.signupLink}
        </Link>
      </p>
    </div>
  );
}
