"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestPasswordReset, type FormState } from "@/app/actions/auth";
import { Alert, Field, SubmitButton } from "@/components/ui";
import type { Messages } from "@/i18n";

export function ForgotForm({ m, pending }: { m: Messages["auth"]["forgot"]; pending: string }) {
  const [state, action] = useActionState(requestPasswordReset, { status: "idle" } as FormState);
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.info && <Alert tone="success">{state.info}</Alert>}
      <Field label={m.email} name="email" type="email" autoComplete="email" inputMode="email" required dirLtr defaultValue={state.values?.email} error={state.fieldErrors?.email} />
      <SubmitButton pendingLabel={pending}>{m.submit}</SubmitButton>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-brand underline-offset-4 hover:underline">
          {m.back}
        </Link>
      </p>
    </form>
  );
}
