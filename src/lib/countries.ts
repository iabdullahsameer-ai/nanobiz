import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";

export type Country = { code: CountryCode; name: string; dial: string };

const icuNames = new Intl.DisplayNames(["ar"], { type: "region" });
const overrides: Record<string, string> = { PS: "فلسطين" };
const arNames = { of: (code: string) => overrides[code] ?? icuNames.of(code) };

/** Every country with a phone numbering plan, Arabic names, Egypt first. */
export const countries: Country[] = getCountries()
  .map((code) => ({ code, name: arNames.of(code) ?? code, dial: `+${getCountryCallingCode(code)}` }))
  .sort((a, b) => (a.code === "EG" ? -1 : b.code === "EG" ? 1 : a.name.localeCompare(b.name, "ar")));

export const countryCodes = new Set<string>(countries.map((c) => c.code));

export function countryName(code: string) {
  return arNames.of(code) ?? code;
}
