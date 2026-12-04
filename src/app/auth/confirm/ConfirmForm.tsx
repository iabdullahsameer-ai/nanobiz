"use client";

import { useActionState } from "react";
import Link from "next/link";
import { verifyEmailLink, type FormState } from "@/app/actions/auth";
import { Alert, SubmitButton } from "@/components/ui";

type Props = {
  tokenHash: string;
  type: string;
  submit: string;
  pending: string;
  forgotLabel: string;
  loginLabel: string;
};

export function ConfirmForm({ tokenHash, type, submit, pending, forgotLabel, loginLabel }: Props) {
  const [state, action] = useActionState(verifyEmailLink, { status: "idle" } as FormState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      {state.error && (
        <Alert tone="error">
          {state.error}{" "}
          <Link href={type === "recovery" ? "/forgot-password" : "/login"} className="font-semibold underline">
            {type === "recovery" ? forgotLabel : loginLabel}
          </Link>
        </Alert>
      )}
      <SubmitButton pendingLabel={pending}>{submit}</SubmitButton>
    </form>
  );
}
