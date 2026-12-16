"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fill, formatDate, formatRelative } from "@/i18n/config";

/** Re-renders every so often so relative times keep moving while the page is open. */
function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** "3 minutes ago", with the exact Malabo time on hover. */
export function TimeAgo({ value, className = "" }: { value: string | Date; className?: string }) {
  const { locale, t } = useI18n();
  const now = useNow(15_000);
  const date = new Date(value);
  const seconds = (now - date.getTime()) / 1000;
  const text = seconds < 45 ? t.time.justNow : formatRelative(locale, date, new Date(now));
  return (
    <time dateTime={date.toISOString()} title={formatDate(locale, date, { dateStyle: "medium", timeStyle: "short" })} className={`whitespace-nowrap ${className}`} suppressHydrationWarning>
      {text}
    </time>
  );
}

/** A wait in hours shown as minutes, hours or days. */
export function Wait({ hours }: { hours: number | null }) {
  const { t } = useI18n();
  if (hours === null) return <span className="text-ink-3">–</span>;
  if (hours < 1) return <>{fill(t.common.minutes, { n: Math.max(1, Math.round(hours * 60)) })}</>;
  if (hours < 48) return <>{fill(t.common.hours, { n: Math.round(hours) })}</>;
  return <>{fill(t.common.days, { n: Math.round(hours / 24) })}</>;
}

export function DateText({ value, withTime = false }: { value: string | Date | null; withTime?: boolean }) {
  const { locale } = useI18n();
  if (!value) return <span className="text-ink-3">–</span>;
  return (
    <time dateTime={new Date(value).toISOString()} className="whitespace-nowrap" suppressHydrationWarning>
      {formatDate(locale, value, withTime ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" })}
    </time>
  );
}
