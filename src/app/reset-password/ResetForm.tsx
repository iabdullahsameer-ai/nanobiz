"use client";

import { useActionState } from "react";
import { setNewPassword, type FormState } from "@/app/actions/auth";
import { Alert, PasswordField, SubmitButton } from "@/components/ui";
import type { Messages } from "@/i18n";

type Props = { m: Messages["auth"]["reset"]; hint: string; common: Messages["common"] };

export function ResetForm({ m, hint, common }: Props) {
  const [state, action] = useActionState(setNewPassword, { status: "idle" } as FormState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <PasswordField label={m.password} name="password" autoComplete="new-password" required hint={hint} error={e.password} showLabel={common.show} hideLabel={common.hide} />
      <PasswordField label={m.confirmPassword} name="confirmPassword" autoComplete="new-password" required error={e.confirmPassword} showLabel={common.show} hideLabel={common.hide} />
      <SubmitButton pendingLabel={common.loading}>{m.submit}</SubmitButton>
    </form>
  );
}
