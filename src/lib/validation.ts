import { z } from "zod";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { countryCodes } from "@/lib/countries";

/** Error values are keys of messages.errors in the i18n files. */
export type ErrorKey =
  | "nameLength"
  | "emailInvalid"
  | "passwordWeak"
  | "passwordMismatch"
  | "countryInvalid"
  | "phoneInvalid"
  | "roleRequired"
  | "sellerEgyptOnly"
  | "termsRequired"
  | "required";

const email = z.string().trim().toLowerCase().max(254).email({ error: "emailInvalid" });
export const password = z
  .string()
  .min(8, { error: "passwordWeak" })
  .max(72, { error: "passwordWeak" })
  .regex(/[A-Za-z]/, { error: "passwordWeak" })
  .regex(/[0-9]/, { error: "passwordWeak" });

const fullName = z.string().trim().min(2, { error: "nameLength" }).max(100, { error: "nameLength" });

export function normalizePhone(raw: string, country: string): string | null {
  const parsed = parsePhoneNumberFromString(raw.trim(), country as CountryCode);
  return parsed && parsed.isValid() ? parsed.number : null;
}

export const signupSchema = z
  .object({
    fullName,
    email,
    password,
    confirmPassword: z.string(),
    country: z.string().refine((c) => countryCodes.has(c), { error: "countryInvalid" }),
    phone: z.string().trim().min(4, { error: "phoneInvalid" }).max(30, { error: "phoneInvalid" }),
    wantsBuy: z.boolean(),
    wantsSell: z.boolean(),
    terms: z.literal(true, { error: "termsRequired" }),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword)
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "passwordMismatch" });
    if (!v.wantsBuy && !v.wantsSell) ctx.addIssue({ code: "custom", path: ["role"], message: "roleRequired" });
    if (v.wantsSell && v.country !== "EG")
      ctx.addIssue({ code: "custom", path: ["role"], message: "sellerEgyptOnly" });
    if (countryCodes.has(v.country) && !normalizePhone(v.phone, v.country))
      ctx.addIssue({ code: "custom", path: ["phone"], message: "phoneInvalid" });
  });

export const loginSchema = z.object({ email, password: z.string().min(1, { error: "required" }).max(72) });

export const emailOnlySchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], error: "passwordMismatch" });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, { error: "required" }).max(72), password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], error: "passwordMismatch" });

export const profileSchema = z.object({ fullName, phone: z.string().trim().min(4, { error: "phoneInvalid" }).max(30) });

/** Flattens zod issues to { field: errorKey } (first error per field). */
export function fieldErrors(error: z.ZodError): Record<string, ErrorKey> {
  const out: Record<string, ErrorKey> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message as ErrorKey;
  }
  return out;
}
