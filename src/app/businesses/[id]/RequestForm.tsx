"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { createPurchaseRequest, type RequestFormState } from "@/app/actions/requests";
import { Alert, Field, SubmitButton } from "@/components/ui";
import type { Messages } from "@/i18n";

type R = Messages["requests"];
type Method = "phone" | "whatsapp" | "email";

export function RequestForm({ businessId, r, loading, phone, email }: { businessId: string; r: R; loading: string; phone: string; email: string }) {
  const [state, action] = useActionState(createPurchaseRequest, { status: "idle" } as RequestFormState);
  const [method, setMethod] = useState<Method>((state.values?.method as Method) || "whatsapp");
  const [value, setValue] = useState(state.values?.value || (method === "email" ? email : phone));
  const messageId = useId();

  if (state.status === "sent") {
    return (
      <div className="space-y-3">
        <Alert tone="success">{state.mailFailed ? r.sentMailFailed : r.sent}</Alert>
        <Link href="/requests" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover">
          {r.track}
        </Link>
      </div>
    );
  }

  const pick = (m: Method) => {
    setMethod(m);
    // switch the prefilled value only if the buyer hasn't typed their own
    if (value === phone || value === email || value === "") setValue(m === "email" ? email : phone);
  };
  const f = state.fields ?? {};

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="businessId" value={businessId} />
      {state.error && <Alert tone="error">{state.error}</Alert>}

      <div>
        <label htmlFor={messageId} className="mb-1.5 block text-sm font-semibold">{r.message}</label>
        <textarea
          id={messageId}
          name="message"
          required
          minLength={20}
          maxLength={2000}
          rows={5}
          defaultValue={state.values?.message}
          aria-invalid={f.message ? true : undefined}
          className={`block w-full rounded-xl border bg-white px-4 py-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30 ${f.message ? "border-red-400" : "border-line"}`}
        />
        {f.message ? <p className="mt-1.5 text-sm text-red-700">{f.message}</p> : <p className="mt-1.5 text-xs text-ink-muted">{r.messageHint}</p>}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{r.method}</legend>
        <div className="flex flex-wrap gap-2">
          {(["whatsapp", "phone", "email"] as const).map((m) => (
            <label
              key={m}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-semibold ${method === m ? "border-brand bg-surface text-brand" : "border-line bg-white"}`}
            >
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => pick(m)} className="accent-[#5B2EE5]" />
              {r.methods[m]}
            </label>
          ))}
        </div>
        {f.method && <p className="mt-1.5 text-sm text-red-700">{f.method}</p>}
      </fieldset>

      <Field
        label={r.value}
        name="value"
        type={method === "email" ? "email" : "tel"}
        inputMode={method === "email" ? "email" : "tel"}
        autoComplete={method === "email" ? "email" : "tel"}
        dirLtr
        value={value}
        onChange={(e) => setValue(e.target.value)}
        hint={method === "email" ? r.valueHintEmail : r.valueHintPhone}
        error={f.value}
      />

      <SubmitButton pendingLabel={loading} className="sm:w-auto">{r.submit}</SubmitButton>
    </form>
  );
}
