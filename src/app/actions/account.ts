"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { allow } from "@/lib/rate-limit";
import { accountDeletionAdminEmail, sendLoggedEmail } from "@/lib/email";

/** Flags the account for deletion and tells the admin; the admin deletes it for good. */
export async function requestAccountDeletion() {
  const user = await requireUser("/account");
  if (user.profile?.is_admin) redirect("/account");
  if (!(await allow([{ scope: "deletion-request", id: user.id, max: 3, windowSeconds: 24 * 3600 }]))) redirect("/account?deletion=limited");

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_account_deletion");
  if (error) {
    console.error("deletion request failed", error.code, error.message);
    redirect("/account?deletion=error");
  }
  await sendLoggedEmail(
    "account_deletion",
    env.adminEmail,
    accountDeletionAdminEmail({ name: user.profile?.full_name ?? "", email: user.email, link: `${env.siteUrl}/admin/users/${user.id}` }),
  );
  revalidatePath("/account");
  redirect("/account?deletion=requested");
}

export async function cancelAccountDeletion() {
  await requireUser("/account");
  const supabase = await createClient();
  await supabase.rpc("cancel_account_deletion");
  revalidatePath("/account");
  redirect("/account?deletion=cancelled");
}
