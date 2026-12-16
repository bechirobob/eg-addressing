"use client";

// The latest changes to reach the register, set as board rows: Malabo time, what happened, the
// code or case, and where. A row that arrives after the page opened drops in and holds yellow.

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useMemo, useRef } from "react";
import { useLive, type LiveEvent } from "@/components/live/live-provider";
import { Sep } from "@/components/ui/sep";
import { useI18n } from "@/i18n/client";
import { formatDate } from "@/i18n/config";
import { eventStage, eventTitle, type EventStage } from "@/lib/events";
import { spring } from "@/lib/motion";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const SHOW = 6;

/** Mark beside an event: the colour of its stage, red when refused or disputed, hollow otherwise. */
const STAGE_MARK: Record<EventStage, string> = {
  trouble: "bg-route",
  register: "bg-green",
  evidence: "bg-magenta",
  field: "bg-teal",
  request: "bg-blue",
  other: "ring-1 ring-inset ring-ink-3",
};
const kindTone = (e: LiveEvent) => STAGE_MARK[eventStage(e)];

export function Arrivals({ initial }: { initial: LiveEvent[] }) {
  const { t, locale } = useI18n();
  const live = useLive();
  const reduced = useReducedMotion();
  const firstSeen = useRef<number | null>(null);

  const rows = useMemo(() => {
    const byId = new Map<number, LiveEvent>();
    for (const e of [...live.events, ...initial]) if (!byId.has(e.id)) byId.set(e.id, e);
    return [...byId.values()].sort((a, b) => b.id - a.id).slice(0, SHOW);
  }, [live.events, initial]);
  if (firstSeen.current === null) firstSeen.current = rows[0]?.id ?? 0;

  return (
    <section data-tour="activity" aria-labelledby="arrivals-title" className="min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="arrivals-title" className="panel-title">
          {t.board.arrivals.title}
        </h2>
        <Link href="/activity" className="text-body-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline">
          {t.board.arrivals.all}
        </Link>
      </div>
      <p className="mt-1 text-body-sm text-ink-2">{t.board.arrivals.note}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-body text-ink-3">{t.board.arrivals.empty}</p>
      ) : (
        <ol className="mt-3 border-t border-line">
          <AnimatePresence initial={false}>
            {rows.map((e) => {
              const arrived = e.id > (firstSeen.current ?? 0);
              const body = (
                <>
                  <time dateTime={e.at} className="w-[4.5ch] shrink-0 tabular-nums text-ink-2" suppressHydrationWarning>
                    {formatDate(locale, e.at, { hour: "2-digit", minute: "2-digit" })}
                  </time>
                  <span aria-hidden="true" className={`mt-[7px] size-2 shrink-0 rounded-[1px] ${kindTone(e)}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`inline rounded-[var(--radius-xs)] font-semibold ${arrived ? "arrival-hold" : "text-ink"}`}>{eventTitle(t, e)}</span>
                    <span className="block truncate text-caption text-ink-3">
                      <span className="font-mono text-ink-2">{e.subjectRef}</span>
                      {e.district ? <><Sep />{e.district}</> : null}
                    </span>
                  </span>
                </>
              );
              return (
                <motion.li
                  key={e.id}
                  layout={reduced ? false : "position"}
                  initial={reduced ? false : { opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={spring.ui}
                  className="border-b border-line"
                >
                  {e.href ? (
                    <Link href={e.href} className="-mx-2 flex items-start gap-3 rounded-[var(--radius-sm)] px-2 py-2 text-body transition-colors duration-100 hover:bg-hover">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 py-2 text-body">{body}</div>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
}
