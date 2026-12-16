"use client";

// The console's heartbeat as a dot: green and breathing while the simulator commits changes, red
// when it has gone quiet. The status words are read out to assistive technology only.

import { useI18n } from "@/i18n/client";
import { fill } from "@/i18n/config";
import { heartbeatAge, useLive } from "./live-provider";

const STALE_SECONDS = 30;

function Dot({ alive }: { alive: boolean }) {
  return (
    <span className="relative grid size-4 shrink-0 place-items-center" aria-hidden="true">
      {alive ? <span className="live-ring absolute inset-0 rounded-full bg-ink/30" /> : null}
      <span className={`relative size-2 rounded-full ${alive ? "bg-ink" : "bg-route"}`} />
    </span>
  );
}

export function LivePulse() {
  const { t } = useI18n();
  const live = useLive();
  const age = heartbeatAge(live);
  const alive = live.connected && age !== null && age < STALE_SECONDS;
  const status = alive ? t.common.live : age === null ? t.common.paused : fill(t.system.parts.stale, { n: age });

  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-ink-2" role="status" aria-live="polite">
      <Dot alive={alive} />
      <span className="sr-only">{status}</span>
    </span>
  );
}
