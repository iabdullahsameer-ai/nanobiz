"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";
import { UUID_RE } from "@/lib/seller";

export type FavoriteResult = { ok: boolean; favorite: boolean; error?: "login" | "limit" | "generic" };

/** Adds or removes a favorite. RLS allows it only for buyers and only on approved businesses. */
export async function setFavorite(businessId: string, favorite: boolean): Promise<FavoriteResult> {
  const user = await getCurrentUser();
  if (!user?.profile?.is_buyer) return { ok: false, favorite: !favorite, error: "login" };
  if (!UUID_RE.test(businessId)) return { ok: false, favorite: !favorite, error: "generic" };

  const supabase = await createClient();
  if (favorite) {
    const { error } = await supabase.from("favorites").insert({ business_id: businessId });
    // already a favorite (duplicate key) is fine
    if (error && error.code !== "23505") {
      return { ok: false, favorite: false, error: error.hint === "favorites_limit" ? "limit" : "generic" };
    }
  } else {
    const { error } = await supabase.from("favorites").delete().eq("user_id", user.id).eq("business_id", businessId);
    if (error) return { ok: false, favorite: true, error: "generic" };
  }
  revalidatePath("/favorites");
  return { ok: true, favorite };
}
