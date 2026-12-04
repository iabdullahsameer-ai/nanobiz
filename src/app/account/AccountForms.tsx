"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword, updateProfile, type FormState } from "@/app/actions/auth";
import { Alert, Field, PasswordField, SubmitButton } from "@/components/ui";
import type { Messages } from "@/i18n";

type M = Messages["account"];

export function ProfileForm({ m, pending, fullName, phone }: { m: M; pending: string; fullName: string; phone: string }) {
  const [state, action] = useActionState(updateProfile, { status: "idle" } as FormState);
  const v = state.values ?? { fullName, phone };
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.info && <Alert tone="success">{state.info}</Alert>}
      <Field label={m.fullName} name="fullName" autoComplete="name" defaultValue={v.fullName} error={state.fieldErrors?.fullName} key={`n-${v.fullName}`} />
      <Field label={m.phone} name="phone" type="tel" inputMode="tel" autoComplete="tel" dirLtr defaultValue={v.phone} error={state.fieldErrors?.phone} key={`p-${v.phone}`} />
      <SubmitButton pendingLabel={pending} className="sm:w-auto">
        {m.saveProfile}
      </SubmitButton>
    </form>
  );
}

export function PasswordForm({ m, pending, hint, show, hide }: { m: M; pending: string; hint: string; show: string; hide: string }) {
  const [state, action] = useActionState(changePassword, { status: "idle" } as FormState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.info && <Alert tone="success">{state.info}</Alert>}
      <PasswordField label={m.currentPassword} name="currentPassword" autoComplete="current-password" error={e.currentPassword} showLabel={show} hideLabel={hide} />
      <PasswordField label={m.newPassword} name="password" autoComplete="new-password" hint={hint} error={e.password} showLabel={show} hideLabel={hide} />
      <PasswordField label={m.confirmPassword} name="confirmPassword" autoComplete="new-password" error={e.confirmPassword} showLabel={show} hideLabel={hide} />
      <SubmitButton pendingLabel={pending} className="sm:w-auto">
        {m.savePassword}
      </SubmitButton>
    </form>
  );
}
