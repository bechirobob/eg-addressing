"use client";
import { LOCALE_COOKIE, isLocale } from "./config";

/**
 * The console is read-only at the edge (GET and HEAD only), so the language is a cookie set in the
 * browser; the caller refreshes the route to render in the new language.
 */
export function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}
