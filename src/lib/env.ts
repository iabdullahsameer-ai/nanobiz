import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabasePublishableKey() {
    return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  },
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get siteUrl() {
    return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.nanobiz.online").replace(/\/$/, "");
  },
  get rateLimitSalt() {
    return required("RATE_LIMIT_SALT");
  },
  get resendApiKey() {
    return required("RESEND_API_KEY");
  },
  /** Replies to app emails go here. */
  get adminEmail() {
    return required("ADMIN_EMAIL");
  },
};
