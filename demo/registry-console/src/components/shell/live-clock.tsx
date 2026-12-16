"use client";

// Malabo time beside the register's heartbeat. The dot breathes green while the simulator commits
// changes and turns yellow when it has been quiet for half a minute. The clock renders after mount,
// so the server's time never disagrees with the visitor's first paint.

import { useEffect, useState } from "react";
import { heartbeatAge, useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill } from "@/i18n/config";

const STALE_SECONDS = 30;

function useMalaboTime(locale: string) {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const format = new Intl.DateTimeFormat(locale === "es" ? "es-GQ" : "en-GB", { timeZone: "Africa/Malabo", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const tick = () => setNow(format.format(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [locale]);
  return now;
}

export function LiveClock() {
  const { t, locale } = useI18n();
  const live = useLive();
  const age = heartbeatAge(live);
  const alive = live.connected && age !== null && age < STALE_SECONDS;
  const status = alive ? t.common.live : age === null ? t.common.paused : fill(t.system.parts.stale, { n: age });
  const time = useMalaboTime(locale);

  return (
    <div role="status" aria-live="polite" className="flex h-9 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-body-sm text-ink-2 sm:ring-1 sm:ring-inset sm:ring-line">
      <span className="relative grid size-3 shrink-0 place-items-center" aria-hidden="true">
        {alive ? <span className="live-ring absolute inset-0 rounded-full bg-green/35" /> : null}
        <span className={`relative size-2 rounded-full ${alive ? "bg-green" : "bg-signal ring-1 ring-ink"}`} />
      </span>
      <span className="sr-only">{status}</span>
      <span aria-hidden="true" className="hidden font-semibold text-ink sm:inline">
        {status}
      </span>
      <span aria-hidden="true" className="hidden tabular-nums md:inline">
        {t.nav.malabo} {time ?? "--:--:--"}
      </span>
    </div>
  );
}
