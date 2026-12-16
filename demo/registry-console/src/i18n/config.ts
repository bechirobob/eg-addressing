export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "registry_locale";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "es";
}

/** Replaces {name} placeholders. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

export function numberFormat(locale: Locale, options?: Intl.NumberFormatOptions) {
  // Spanish leaves four-digit numbers ungrouped by default; group them so columns of figures line up.
  return new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-GB", { useGrouping: "always", ...options });
}

export function formatNumber(locale: Locale, value: number, options?: Intl.NumberFormatOptions) {
  return numberFormat(locale, options).format(value);
}

export function formatPercent(locale: Locale, ratio: number, digits = 1) {
  return numberFormat(locale, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(ratio);
}

/** Decimal places for a share of a whole: one when a real share would round to 0%, none otherwise. */
export function shareDigits(ratio: number) {
  return ratio > 0 && ratio < 0.005 ? 1 : 0;
}

/** A share of a whole as a whole percent, keeping one decimal so a small real share never reads 0%. */
export function formatShare(locale: Locale, ratio: number) {
  return formatPercent(locale, ratio, shareDigits(ratio));
}

export function formatDate(locale: Locale, value: Date | string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { timeZone: "Africa/Malabo", ...options }).format(new Date(value));
}

/** "3 hours ago" style, against a reference time (defaults to now). */
export function formatRelative(locale: Locale, value: Date | string, now: Date = new Date()) {
  const seconds = (new Date(value).getTime() - now.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale === "es" ? "es-ES" : "en-GB", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "minute");
}
