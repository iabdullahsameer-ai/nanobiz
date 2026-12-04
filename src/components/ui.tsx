"use client";

import { useFormStatus } from "react-dom";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

export function Alert({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const styles = {
    error: "border-red-300 bg-red-50 text-red-900",
    success: "border-lime bg-lime/30 text-ink",
    info: "border-line bg-white text-ink",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${styles}`}>
      {children}
    </div>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  dirLtr?: boolean;
};

export function Field({ label, name, error, hint, dirLtr, className, ...rest }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        dir={dirLtr ? "ltr" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errId].filter(Boolean).join(" ") || undefined}
        className={`block min-h-12 w-full rounded-xl border bg-white px-4 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30 ${
          dirLtr ? "text-left" : ""
        } ${error ? "border-red-400" : "border-line"}`}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "type"> & { showLabel: string; hideLabel: string }) {
  const { showLabel, hideLabel, ...rest } = props;
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Field {...rest} type={visible ? "text" : "password"} dirLtr />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute end-2 top-[2.1rem] rounded-lg px-2 py-1.5 text-xs font-semibold text-brand hover:bg-surface"
        aria-pressed={visible}
      >
        {visible ? hideLabel : showLabel}
      </button>
    </div>
  );
}

export function SubmitButton({ children, pendingLabel, className = "" }: { children: ReactNode; pendingLabel: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand px-6 font-semibold text-white transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-70 ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function SecondaryButton({ children, pendingLabel }: { children: ReactNode; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center rounded-xl border border-brand px-5 text-sm font-semibold text-brand transition hover:bg-surface disabled:opacity-70"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
