"use client";

import { useActionState } from "react";
import { resendConfirmation, type FormState } from "@/app/actions/auth";
import { Alert, SecondaryButton } from "@/components/ui";

export function ResendConfirmForm({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const [state, action] = useActionState(resendConfirmation, { status: "idle" } as FormState);
  return (
    <form action={action} className="space-y-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.fieldErrors?.email && <Alert tone="error">{state.fieldErrors.email}</Alert>}
      {state.info && <Alert tone="success">{state.info}</Alert>}
      <SecondaryButton pendingLabel={pendingLabel}>{label}</SecondaryButton>
    </form>
  );
}
