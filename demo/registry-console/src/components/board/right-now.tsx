"use client";

// Right now: the register's standing figures as a live ledger, one row per fact, each opening the
// page behind it. Rows carry the colour of the stage they count, the same as the charts.

import Link from "next/link";
import type { ReactNode } from "react";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import { coverage, sumPace } from "@/lib/board";
import type { LiveCounts } from "@/lib/data/live";
import { useBoard } from "./board-data";
import { FlipText } from "./flip-number";

interface Part {
  label: string;
  value: number;
  fill: string;
}

/** A thin bar split into parts, each in its stage colour and named beside it. */
function Split({ parts, format }: { parts: Part[]; format: (v: number) => string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="mt-2">
      <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-[var(--radius-hairline)] bg-line" aria-hidden="true">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span key={p.label} className={`h-full ${p.fill}`} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-caption text-ink-2">
        {parts.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-[var(--radius-hairline)] ${p.fill}`} />
            {p.label}
            <span className="font-medium text-ink tabular-nums">{format(p.value)}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

function Row({ href, swatch, label, value, children }: { href?: string; swatch: string; label: string; value: ReactNode; children?: ReactNode }) {
  const body = (
    <>
      <span aria-hidden="true" className={`mt-[7px] size-2 shrink-0 rounded-[var(--radius-hairline)] ${swatch}`} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-body text-ink-2">{label}</span>
          <span className="text-heading-sm text-ink tabular-nums">{value}</span>
        </span>
        {children}
      </span>
    </>
  );
  const row = "-mx-2 flex items-start gap-3 rounded-[var(--radius-sm)] px-2 py-3";
  return (
    <li className="border-b border-line/70 last:border-0">
      {href ? (
        <Link href={href} className={`${row} transition-colors duration-100 hover:bg-hover`}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

export function RightNow({ initial, medianDays }: { initial: LiveCounts; medianDays: number | null }) {
  const { t, locale } = useI18n();
  const n = t.board.now;
  const live = useLive();
  const board = useBoard();
  const counts = live.counts ?? initial;
  const num = (v: number) => formatNumber(locale, v);
  const nation = sumPace(board.pace);
  const share = coverage({ ...nation, addresses: counts.register });
  const toVisit = Math.max(0, counts.inProgress - counts.received);

  return (
    <section data-tour="now" aria-labelledby="now-title" className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <h2 id="now-title" className="panel-title">
        {n.title}
      </h2>
      <p className="panel-note">{n.note}</p>
      {/* When the row is taller than the ledger, the rows spread out instead of leaving a gap below. */}
      <ul className="mt-3 flex flex-1 flex-col justify-between">
        <Row href="/addresses" swatch="bg-green" label={n.register} value={<FlipText text={num(counts.register)} />}>
          <span className="mt-1 block text-caption text-ink-2 tabular-nums">{fill(n.registerDetail, { share: formatShare(locale, share), n: num(nation.buildings) })}</span>
        </Row>
        <Row href="/releases" swatch="bg-green" label={n.public} value={<FlipText text={num(counts.public)} />}>
          <span className="mt-1 block text-caption text-ink-2 tabular-nums">{fill(n.publicDetail, { n: num(counts.reserved) })}</span>
        </Row>
        <Row href="/requests" swatch="bg-blue" label={n.inProgress} value={<FlipText text={num(counts.inProgress)} />}>
          <Split
            format={num}
            parts={[
              { label: n.atDesk, value: counts.received, fill: "bg-blue" },
              { label: n.toVisit, value: toVisit, fill: "bg-teal" },
            ]}
          />
        </Row>
        <Row href="/field" swatch="bg-teal" label={n.agents} value={<FlipText text={num(counts.agentsOut)} />}>
          <span className="mt-1 block text-caption text-ink-2 tabular-nums">{fill(n.agentsDetail, { n: num(counts.visitsToday) })}</span>
        </Row>
        <Row swatch="bg-ink" label={n.speed} value={medianDays === null ? "–" : formatNumber(locale, medianDays, { maximumFractionDigits: 1 })}>
          <span className="mt-1 block text-caption text-ink-2">{n.speedDetail}</span>
        </Row>
      </ul>
    </section>
  );
}
