import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

type Rule = { scope: string; id: string; max: number; windowSeconds: number };

function hashKey(scope: string, id: string) {
  return createHash("sha256").update(`${env.rateLimitSalt}:${scope}:${id.toLowerCase()}`).digest("hex");
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * Returns true when every rule still has room. Each passing rule records a hit.
 * Fails closed: if the check itself errors, the action is refused.
 */
export async function allow(rules: Rule[]): Promise<boolean> {
  const db = createAdminClient();
  for (const r of rules) {
    const { data, error } = await db.rpc("check_rate_limit", {
      p_key: hashKey(r.scope, r.id),
      p_max: r.max,
      p_window_seconds: r.windowSeconds,
    });
    if (error) {
      console.error("rate limit check failed", error.message);
      return false;
    }
    if (data !== true) return false;
  }
  return true;
}

const HOUR = 3600;
const QUARTER = 900;

export const limits = {
  signup: (ip: string, email: string): Rule[] => [
    { scope: "signup-ip", id: ip, max: 5, windowSeconds: HOUR },
    { scope: "signup-email", id: email, max: 3, windowSeconds: HOUR },
  ],
  login: (ip: string, email: string): Rule[] => [
    { scope: "login-ip", id: ip, max: 30, windowSeconds: QUARTER },
    { scope: "login-email", id: email, max: 8, windowSeconds: QUARTER },
  ],
  emailSend: (ip: string, email: string): Rule[] => [
    { scope: "mail-ip", id: ip, max: 10, windowSeconds: HOUR },
    { scope: "mail-email", id: email, max: 3, windowSeconds: HOUR },
  ],
  purchaseRequest: (userId: string): Rule[] => [
    { scope: "request-hour", id: userId, max: 5, windowSeconds: HOUR },
    { scope: "request-day", id: userId, max: 20, windowSeconds: 24 * HOUR },
  ],
  passwordChange: (userId: string): Rule[] => [
    { scope: "pw-change", id: userId, max: 5, windowSeconds: QUARTER },
  ],
};
