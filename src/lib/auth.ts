import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  country: string;
  phone: string | null;
  is_buyer: boolean;
  is_seller: boolean;
  is_admin: boolean;
  suspended_at: string | null;
  deletion_requested_at: string | null;
};

export type CurrentUser = { id: string; email: string; profile: Profile | null };

/** The signed-in, email-confirmed user, verified with Supabase Auth (or null). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || !data.user.email_confirmed_at) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, country, phone, is_buyer, is_seller, is_admin, suspended_at, deletion_requested_at")
    .eq("id", data.user.id)
    .maybeSingle<Profile>();

  // a suspended account is treated as signed out everywhere (the auth ban also stops refreshes)
  if (profile?.suspended_at) return null;
  return { id: data.user.id, email: data.user.email ?? "", profile: profile ?? null };
});

export async function requireUser(nextPath = "/account"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
