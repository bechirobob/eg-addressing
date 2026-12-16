import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { en, type Dict } from "./en";
import { es } from "./es";

const DICTIONARIES: Record<Locale, Dict> = { en, es };

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(value)) return value;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*es\b/i.test(accept) ? "es" : DEFAULT_LOCALE;
}

export async function getDict(): Promise<{ locale: Locale; t: Dict }> {
  const locale = await getLocale();
  return { locale, t: DICTIONARIES[locale] };
}

export function dictFor(locale: Locale): Dict {
  return DICTIONARIES[locale];
}
