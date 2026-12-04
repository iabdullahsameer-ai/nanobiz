"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getMessages } from "@/i18n";
import { env } from "@/lib/env";
import { allow, clientIp, limits } from "@/lib/rate-limit";
import { getCurrentUser, safeNext } from "@/lib/auth";
import {
  changePasswordSchema,
  emailOnlySchema,
  fieldErrors,
  loginSchema,
  newPasswordSchema,
  normalizePhone,
  profileSchema,
  signupSchema,
} from "@/lib/validation";

export type FormState = {
  status: "idle" | "error" | "success";
  error?: string;
  info?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  showResend?: boolean;
};

const PENDING_EMAIL_COOKIE = "nano_pending_email";

function t() {
  return getMessages();
}

function localize(errs: Record<string, string>): Record<string, string> {
  const e = t().errors as Record<string, string>;
  return Object.fromEntries(Object.entries(errs).map(([k, v]) => [k, e[v] ?? e.generic]));
}

function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

async function rememberPendingEmail(email: string) {
  (await cookies()).set(PENDING_EMAIL_COOKIE, email, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
  });
}

// ───────────── sign up ─────────────
export async function signUp(_prev: FormState, fd: FormData): Promise<FormState> {
  const role = str(fd, "role");
  const values = {
    fullName: str(fd, "fullName"),
    email: str(fd, "email"),
    country: str(fd, "country"),
    phone: str(fd, "phone"),
    role,
    terms: str(fd, "terms") === "on" ? "on" : "",
  };
  const parsed = signupSchema.safeParse({
    ...values,
    password: str(fd, "password"),
    confirmPassword: str(fd, "confirmPassword"),
    wantsBuy: role === "buyer" || role === "both",
    wantsSell: role === "seller" || role === "both",
    terms: values.terms === "on",
  });
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)), values };

  const d = parsed.data;
  if (!(await allow(limits.signup(await clientIp(), d.email))))
    return { status: "error", error: t().errors.rateLimited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/confirm`,
      data: {
        full_name: d.fullName,
        country: d.country,
        phone: normalizePhone(d.phone, d.country),
        is_buyer: d.wantsBuy,
        is_seller: d.wantsSell,
        terms_accepted: true,
      },
    },
  });

  if (error) {
    if (error.code === "weak_password") return { status: "error", fieldErrors: { password: t().errors.passwordWeak }, values };
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")
      return { status: "error", error: t().errors.rateLimited, values };
    if (error.code === "email_address_invalid") return { status: "error", fieldErrors: { email: t().errors.emailInvalid }, values };
    console.error("signUp failed", error.code, error.message);
    return { status: "error", error: t().errors.generic, values };
  }

  // Same response whether or not the email already had an account (no account enumeration).
  await rememberPendingEmail(d.email);
  redirect("/auth/check-email");
}

// ───────────── resend confirmation ─────────────
export async function resendConfirmation(_prev: FormState, fd: FormData): Promise<FormState> {
  const fromCookie = (await cookies()).get(PENDING_EMAIL_COOKIE)?.value ?? "";
  const parsed = emailOnlySchema.safeParse({ email: str(fd, "email") || fromCookie });
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)) };

  const { email } = parsed.data;
  if (!(await allow(limits.emailSend(await clientIp(), email))))
    return { status: "error", error: t().errors.rateLimited };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${env.siteUrl}/auth/confirm` },
  });
  if (error && error.code !== "over_email_send_rate_limit") console.error("resend failed", error.code, error.message);
  if (error?.code === "over_email_send_rate_limit") return { status: "error", error: t().errors.rateLimited };

  return { status: "success", info: t().auth.checkEmail.resent };
}

// ───────────── log in ─────────────
export async function logIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = loginSchema.safeParse({ email: values.email, password: str(fd, "password") });
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)), values };

  const { email, password } = parsed.data;
  if (!(await allow(limits.login(await clientIp(), email))))
    return { status: "error", error: t().errors.rateLimited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      await rememberPendingEmail(email);
      return { status: "error", error: t().errors.emailNotConfirmed, values, showResend: true };
    }
    if (error.code === "invalid_credentials") return { status: "error", error: t().errors.invalidCredentials, values };
    if (error.code === "user_banned") return { status: "error", error: t().errors.suspended, values };
    if (error.code === "over_request_rate_limit") return { status: "error", error: t().errors.rateLimited, values };
    console.error("login failed", error.code, error.message);
    return { status: "error", error: t().errors.generic, values };
  }

  redirect(safeNext(str(fd, "next")));
}

// ───────────── log out ─────────────
export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

// ───────────── forgot password ─────────────
export async function requestPasswordReset(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = emailOnlySchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)), values };

  const { email } = parsed.data;
  if (!(await allow(limits.emailSend(await clientIp(), email))))
    return { status: "error", error: t().errors.rateLimited, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/confirm` });
  if (error?.code === "over_email_send_rate_limit") return { status: "error", error: t().errors.rateLimited, values };
  if (error) console.error("reset request failed", error.code, error.message);

  return { status: "success", info: t().auth.forgot.sent };
}

// ───────────── verify email link (button press, so mail scanners can't use the token) ─────────────
const OTP_TYPES: EmailOtpType[] = ["signup", "recovery", "email_change", "email"];

export async function verifyEmailLink(_prev: FormState, fd: FormData): Promise<FormState> {
  const tokenHash = str(fd, "token_hash");
  const type = str(fd, "type") as EmailOtpType;
  if (!tokenHash || !OTP_TYPES.includes(type)) return { status: "error", error: t().auth.confirm.invalidBody };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    if (error.code !== "otp_expired") console.error("verifyOtp failed", error.code, error.message);
    return { status: "error", error: t().errors.linkExpired };
  }

  (await cookies()).delete(PENDING_EMAIL_COOKIE);
  if (type === "recovery") redirect("/reset-password");
  redirect("/account?confirmed=1");
}

// ───────────── set new password after recovery link ─────────────
export async function setNewPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({ password: str(fd, "password"), confirmPassword: str(fd, "confirmPassword") });
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)) };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { status: "error", error: t().errors.sessionMissing };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { status: "error", fieldErrors: { password: t().errors.samePassword } };
    if (error.code === "weak_password") return { status: "error", fieldErrors: { password: t().errors.passwordWeak } };
    console.error("set password failed", error.code, error.message);
    return { status: "error", error: t().errors.generic };
  }
  redirect("/account?password=changed");
}

// ───────────── account settings ─────────────
export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user?.profile) redirect("/login?next=/account");

  const values = { fullName: str(fd, "fullName"), phone: str(fd, "phone") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)), values };

  const phone = normalizePhone(parsed.data.phone, user.profile.country);
  if (!phone) return { status: "error", fieldErrors: { phone: t().errors.phoneInvalid }, values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone })
    .eq("id", user.id);
  if (error) {
    console.error("profile update failed", error.code, error.message);
    return { status: "error", error: t().errors.generic, values };
  }
  return { status: "success", info: t().account.profileSaved, values: { fullName: parsed.data.fullName, phone } };
}

export async function changePassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");

  const parsed = changePasswordSchema.safeParse({
    currentPassword: str(fd, "currentPassword"),
    password: str(fd, "password"),
    confirmPassword: str(fd, "confirmPassword"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: localize(fieldErrors(parsed.error)) };
  if (!(await allow(limits.passwordChange(user.id)))) return { status: "error", error: t().errors.rateLimited };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    current_password: parsed.data.currentPassword,
  });
  if (error) {
    if (error.code === "same_password") return { status: "error", fieldErrors: { password: t().errors.samePassword } };
    if (error.code === "weak_password") return { status: "error", fieldErrors: { password: t().errors.passwordWeak } };
    if (error.code === "invalid_credentials" || error.code === "reauthentication_needed" || error.status === 400)
      return { status: "error", fieldErrors: { currentPassword: t().errors.currentPasswordWrong } };
    console.error("change password failed", error.code, error.message);
    return { status: "error", error: t().errors.generic };
  }
  return { status: "success", info: t().account.passwordChanged };
}
