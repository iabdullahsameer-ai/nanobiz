import "server-only";
import ar from "./messages/ar.json";

/**
 * All user-facing text lives in ./messages/<locale>.json.
 * Arabic is the only locale for now; adding English means adding en.json
 * with the same keys and choosing the locale here.
 */
export const locales = ["ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";

export type Messages = typeof ar;

const dictionaries: Record<Locale, Messages> = { ar };

export const localeDir: Record<Locale, "rtl" | "ltr"> = { ar: "rtl" };

export function getMessages(locale: Locale = defaultLocale): Messages {
  return dictionaries[locale];
}
