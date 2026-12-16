"use client";

// Work in progress as a gate board, one row per step: what is open, how long it typically waits,
// the oldest item, and a strip of the last 24 hours where each block counts what left the step in
// that hour. An oldest item past its step's limit lights yellow where it stands; a step that has
// gone quiet shows as a run of empty blocks. Signage sits last, held shut until the authority signs.

import { Lock } from "lucide-react";
import Link from "next/link";
import { Wait } from "@/components/registry/time";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber } from "@/i18n/config";
import type { GateKey } from "@/lib/data/board";
import type { QueueKey, QueueRow } from "@/lib/data/overview";
import { useBoard } from "./board-data";
import { FlipText } from "./flip-number";

const GATES: GateKey[] = ["desk", "duplicates", "visits", "evidence", "release", "corrections"];

/** Hours an item may wait at each step before the board asks someone to look. */
const LIMIT_HOURS: Record<GateKey, number> = {
  desk: 48,
  duplicates: 72,
  visits: 72,
  evidence: 48,
  release: 30,
  corrections: 168,
};

/** Each step's hourly bars take the colour of its stage. */
const STAGE_BAR: Record<GateKey, string> = {
  desk: "bg-blue",
  duplicates: "bg-blue",
  visits: "bg-teal",
  evidence: "bg-magenta",
  release: "bg-green",
  corrections: "bg-slate",
};

function Strip({ hours, label, bar }: { hours: number[]; label: string; bar: string }) {
  const max = Math.max(1, ...hours);
  return (
    <span role="img" aria-label={label} className="flex h-6 items-end gap-px sm:gap-[2px]">
      {hours.map((n, i) => (
        <span
          key={i}
          className={`w-full min-w-[2px] rounded-[1px] sm:min-w-[3px] ${n ? bar : "bg-line"}`}
          style={{ height: n ? `${30 + (70 * n) / max}%` : "30%" }}
        />
      ))}
    </span>
  );
}

function Hours({ hours }: { hours: number | null }) {
  return hours === null ? <span className="text-ink-3">–</span> : <Wait hours={hours} />;
}

export function Gates() {
  const { t, locale } = useI18n();
  const board = useBoard();
  const g = t.board.gates;
  const byKey = new Map<QueueKey, QueueRow>(board.queues.map((q) => [q.key, q]));
  const signage = byKey.get("signage");

  return (
    <section data-tour="queues" aria-labelledby="gates-title" className="@container min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <h2 id="gates-title" className="panel-title">
        {g.title}
      </h2>
      <p className="panel-note">{g.note}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-caption font-medium text-ink-3 @xl:whitespace-nowrap">
              <th scope="col" className="py-2 pr-3 @xl:pr-4">{g.step}</th>
              <th scope="col" className="py-2 pr-3 text-right @xl:pr-4">{g.open}</th>
              <th scope="col" className="hidden py-2 pr-4 text-right @xl:table-cell">{g.typical}</th>
              <th scope="col" className="py-2 pr-3 text-right @xl:pr-4">{g.oldest}</th>
              <th scope="col" className="w-[38%] py-2">{g.last24}</th>
            </tr>
          </thead>
          <tbody>
            {GATES.map((key) => {
              const q = byKey.get(key);
              const hours = board.strips[key];
              const left = hours.reduce((a, b) => a + b, 0);
              const overdue = Boolean(q?.open && q.oldestHours !== null && q.oldestHours > LIMIT_HOURS[key]);
              return (
                <tr key={key} className="border-b border-line/70 text-body transition-colors duration-100 hover:bg-hover">
                  <th scope="row" className="py-2.5 pr-3 font-normal @xl:pr-4">
                    <Link href={q?.href ?? "/"} className="font-medium text-ink underline-offset-4 hover:underline">
                      {t.overview.queues.names[key]}
                    </Link>
                  </th>
                  <td className="py-2.5 pr-3 text-right font-medium tabular-nums text-ink @xl:pr-4">
                    <FlipText text={formatNumber(locale, q?.open ?? 0)} />
                  </td>
                  <td className="hidden whitespace-nowrap py-2.5 pr-4 text-right tabular-nums text-ink-2 @xl:table-cell">
                    <Hours hours={q?.open ? q.medianHours : null} />
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-ink-2 @xl:pr-4">
                    <span className={overdue ? "rounded-[var(--radius-tag)] bg-route-soft px-1 font-medium text-route-ink" : ""}>
                      <Hours hours={q?.open ? q.oldestHours : null} />
                    </span>
                    {overdue ? <span className="sr-only">. {fill(g.overdue, { wait: fill(t.common.hours, { n: LIMIT_HOURS[key] }) })}</span> : null}
                  </td>
                  <td className="py-2.5">
                    <span className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <Strip hours={hours} bar={STAGE_BAR[key]} label={fill(g.stripLabel, { n: formatNumber(locale, left) })} />
                      </span>
                      <span className="hidden w-[5ch] shrink-0 text-right text-caption tabular-nums text-ink-3 @xl:block" aria-hidden>
                        {formatNumber(locale, left)}
                      </span>
                    </span>
                  </td>
                </tr>
              );
            })}
            {signage ? (
              <tr className="text-body transition-colors duration-100 hover:bg-hover">
                <th scope="row" className="py-2.5 pr-3 font-normal @xl:pr-4">
                  <Link href={signage.href} className="font-medium text-ink underline-offset-4 hover:underline">
                    {g.signage}
                  </Link>
                </th>
                <td className="py-2.5 pr-3 text-right font-medium tabular-nums text-ink @xl:pr-4">
                  <FlipText text={formatNumber(locale, signage.open)} />
                </td>
                <td className="py-2.5 text-body-sm text-ink-2" colSpan={3}>
                  <span className="inline-flex items-center gap-2">
                    <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                    {g.locked}
                  </span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
