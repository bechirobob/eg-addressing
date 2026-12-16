"use client";

// Provinces as departures: each one heads for full coverage, ranked by when it gets there at its
// own pace. When a refresh changes a figure, the cell turns yellow and stays yellow until the
// next refresh; when the ranking changes, rows slide to their new place instead of jumping. A
// province that is slowing or has stalled shows its status in yellow: someone should look.

import { ArrowDownRight, ArrowUpRight, Check, Minus } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { fill, formatDate, formatNumber, formatShare } from "@/i18n/config";
import { boardOrder, coverage, pacePerDay, paceStatus, projectedArrival, weeklyTrend, type PaceStatus } from "@/lib/board";
import { spring } from "@/lib/motion";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useBoard } from "./board-data";
import { FlipText } from "./flip-number";

type Field = "addresses" | "coverage" | "pace" | "trend" | "arrives" | "status";

const STATUS_MARK: Record<PaceStatus, { tone: string; icon: ReactNode }> = {
  complete: { tone: "text-green-ink", icon: <Check className="size-3.5" aria-hidden="true" /> },
  accelerating: { tone: "text-green-ink", icon: <ArrowUpRight className="size-3.5" aria-hidden="true" /> },
  steady: { tone: "text-ink-2", icon: <Minus className="size-3.5" aria-hidden="true" /> },
  slowing: { tone: "text-route-ink", icon: <ArrowDownRight className="size-3.5" aria-hidden="true" /> },
  stalled: { tone: "text-route-ink", icon: <Minus className="size-3.5" aria-hidden="true" /> },
};

/** A cell's value, lit yellow while it is new. */
function Held({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-[var(--radius-xs)] px-1 transition-colors duration-500 ${on ? "bg-signal text-ink" : ""}`}>{children}</span>
  );
}

export function Departures() {
  const { t, locale } = useI18n();
  const board = useBoard();
  const reduced = useReducedMotion();
  const d = t.board.departures;
  const now = useMemo(() => new Date(board.now), [board.now]);

  const rows = useMemo(
    () =>
      boardOrder(board.pace, now).map((p) => {
        const arrival = projectedArrival(p, now);
        const trend = weeklyTrend(p);
        return {
          ...p,
          values: {
            addresses: formatNumber(locale, p.addresses),
            coverage: formatShare(locale, coverage(p)),
            pace: formatNumber(locale, pacePerDay(p), { maximumFractionDigits: pacePerDay(p) < 10 ? 1 : 0 }),
            trend: trend === null ? "–" : formatNumber(locale, trend, { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }),
            // Upper case, as the hall board sets it; the split line would cut a lower-case l into a "!".
            arrives: arrival ? formatDate(locale, arrival, { month: "short", year: "numeric" }) : d.noDate,
            status: paceStatus(p),
          } satisfies Record<Field, string>,
          share: coverage(p),
        };
      }),
    [board.pace, now, locale, d.noDate],
  );

  // Cells whose value differs from the previous refresh, held until the next one.
  const previous = useRef<Map<string, Record<Field, string>> | null>(null);
  const [held, setHeld] = useState<Set<string>>(new Set());
  useEffect(() => {
    const before = previous.current;
    const changed = new Set<string>();
    if (before) {
      for (const r of rows) {
        const old = before.get(r.code);
        if (!old) continue;
        for (const field of Object.keys(r.values) as Field[]) if (old[field] !== r.values[field]) changed.add(`${r.code}:${field}`);
      }
    }
    previous.current = new Map(rows.map((r) => [r.code, r.values]));
    setHeld(changed);
    // Only a new refresh (or a language change) re-evaluates what is new.
  }, [board.now, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = (code: string, field: Field) => held.has(`${code}:${field}`);

  return (
    <section data-tour="provinces" aria-labelledby="departures-title" className="@container min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="departures-title" className="panel-title">
          {d.title}
        </h2>
        <p className="text-caption text-ink-3">{fill(d.updated, { time: formatDate(locale, now, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) })}</p>
      </div>
      <p className="mt-1 max-w-[62ch] text-body-sm text-ink-2">{d.note}</p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-caption font-medium text-ink-3">
              <th scope="col" className="py-2 pr-3">{d.province}</th>
              <th scope="col" className="hidden py-2 pr-3 text-right @md:table-cell">{d.registered}</th>
              <th scope="col" className="hidden py-2 pr-3 @xl:table-cell">{d.coverage}</th>
              <th scope="col" className="hidden py-2 pr-3 text-right @3xl:table-cell">{d.pace}</th>
              <th scope="col" className="hidden py-2 pr-3 text-right @2xl:table-cell">{d.trend}</th>
              <th scope="col" className="py-2 pr-3 text-right">{d.arrives}</th>
              <th scope="col" className="py-2">{d.status}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const mark = STATUS_MARK[r.values.status as PaceStatus];
              return (
                <motion.tr
                  key={r.code}
                  layout={reduced ? false : "position"}
                  transition={spring.ui}
                  className="border-b border-line/70 text-body transition-colors duration-100 last:border-0 hover:bg-hover"
                >
                  <th scope="row" className="py-2.5 pr-3 font-normal">
                    <Link href={`/places?province=${r.code}`} className="group flex items-baseline gap-2 rounded-[var(--radius-xs)]">
                      <span className="hidden font-mono text-caption text-ink-3 @md:inline">{r.code}</span>
                      <span className="font-semibold text-ink underline-offset-4 group-hover:underline">{r.name}</span>
                    </Link>
                  </th>
                  <td className="hidden py-2.5 pr-3 text-right tabular-nums text-ink @md:table-cell">
                    <Held on={lit(r.code, "addresses")}>
                      <FlipText text={r.values.addresses} />
                    </Held>
                  </td>
                  <td className="hidden py-2.5 pr-3 @xl:table-cell">
                    <span className="flex items-center gap-2.5">
                      <span className="relative h-1.5 w-20 shrink-0 overflow-hidden rounded-[1px] bg-line" aria-hidden="true">
                        <motion.span
                          className="absolute inset-y-0 left-0 bg-green"
                          initial={false}
                          animate={{ width: `${Math.round(r.share * 1000) / 10}%` }}
                          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </span>
                      <Held on={lit(r.code, "coverage")}>
                        <span className="w-10 tabular-nums text-ink-2">{r.values.coverage}</span>
                      </Held>
                    </span>
                  </td>
                  <td className="hidden py-2.5 pr-3 text-right tabular-nums text-ink-2 @3xl:table-cell">
                    <Held on={lit(r.code, "pace")}>{r.values.pace}</Held>
                  </td>
                  <td className="hidden py-2.5 pr-3 text-right tabular-nums @2xl:table-cell">
                    <Held on={lit(r.code, "trend")}>
                      <span className={r.values.trend === "–" ? "text-ink-3" : "text-ink-2"}>{r.values.trend}</span>
                    </Held>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-right font-medium tabular-nums text-ink">
                    <Held on={lit(r.code, "arrives")}>
                      <FlipText text={r.values.arrives} />
                    </Held>
                  </td>
                  <td className="py-2.5">
                    <Held on={lit(r.code, "status")}>
                      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-body-sm font-medium ${lit(r.code, "status") ? "" : mark.tone}`}>
                        {mark.icon}
                        {d.statuses[r.values.status as PaceStatus]}
                      </span>
                    </Held>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
