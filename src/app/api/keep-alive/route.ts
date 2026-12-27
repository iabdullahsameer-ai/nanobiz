import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Called by Vercel Cron (vercel.json) so the free Supabase project keeps seeing
 * daily database activity and is less likely to be paused.
 * It reads as an anonymous visitor (RLS applies) and returns no data, so it needs no secret.
 */
export async function GET() {
  const db = createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.from("listings").select("id").limit(1);
  if (error) console.error("keep-alive failed", error.code, error.message);
  return Response.json({ ok: !error }, { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
