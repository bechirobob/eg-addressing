"use client";

// Service dials: four shares that say how well the register is working, each read over the last
// 30 days with a small mark where it stood in the 30 days before. Every dial takes the colour of
// the stage it measures and opens the page behind it. Higher is better on all four, so a rise is
// drawn in green and a fall in red beside the figure.

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import type { GaugeKey, GaugeReading } from "@/lib/data/board";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useBoard } from "./board-data";

const STAGE: Record<GaugeKey, { arc: string; href: string }> = {
  coverage: { arc: "stroke-green", href: "/places" },
  precision: { arc: "stroke-teal", href: "/field" },
  settled: { arc: "stroke-blue", href: "/requests" },
  firstTry: { arc: "stroke-magenta", href: "/review" },
};

// Dial geometry in viewBox units: a half circle on a 200-wide box, hub at the bottom centre.
const CX = 100;
const CY = 100;
const R = 82;
const BAND = 14;
const TRACK = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
/** A move of less than one percentage point in 30 days is noise, so it reads as steady. */
const STEADY = 1;

function polar(share: number, radius: number) {
  const angle = Math.PI * (1 - share);
  return { x: CX + radius * Math.cos(angle), y: CY - radius * Math.sin(angle) };
}

function Tick({ share, major }: { share: number; major: boolean }) {
  const outer = polar(share, R - BAND / 2 - 3);
  const inner = polar(share, R - BAND / 2 - (major ? 11 : 7));
  return <line x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} className={major ? "stroke-ink-3" : "stroke-line-2"} strokeWidth={major ? 1.5 : 1} />;
}

const TICKS = Array.from({ length: 21 }, (_, i) => i / 20);

/** The dial itself: track, filled arc, ticks, the earlier mark and the needle. Decorative; the figures below carry the reading. */
function Dial({ share, before, arc }: { share: number; before: number | null; arc: string }) {
  const reduce = useReducedMotion();
  // Starts at zero and sweeps to the reading once, the way a gauge wakes up.
  const [shown, setShown] = useState(reduce ? share : 0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(share));
    return () => cancelAnimationFrame(id);
  }, [share]);
  const sweep = reduce ? undefined : "transform 1100ms cubic-bezier(0.22, 1, 0.36, 1), stroke-dasharray 1100ms cubic-bezier(0.22, 1, 0.36, 1)";
  const value = Math.max(0, Math.min(1, shown));
  const mark = before === null ? null : [polar(before, R - BAND / 2 - 3), polar(before, R + BAND / 2 + 3)];

  return (
    <svg viewBox="0 0 200 112" className="block w-full max-w-[220px]" aria-hidden="true">
      <path d={TRACK} fill="none" className="stroke-line-soft" strokeWidth={BAND} />
      <path d={TRACK} fill="none" className={arc} strokeWidth={BAND} pathLength={100} strokeDasharray={`${value * 100} 100`} style={{ transition: sweep }} />
      {TICKS.map((s, i) => (
        <Tick key={s} share={s} major={i % 5 === 0} />
      ))}
      {mark ? <line x1={mark[0].x} y1={mark[0].y} x2={mark[1].x} y2={mark[1].y} className="stroke-ink" strokeWidth={2.5} /> : null}
      <g style={{ transform: `rotate(${value * 180}deg)`, transformOrigin: `${CX}px ${CY}px`, transformBox: "view-box", transition: sweep }}>
        <path d={`M ${CX - (R - 14)} ${CY} L ${CX} ${CY - 3.2} L ${CX + 9} ${CY} L ${CX} ${CY + 3.2} Z`} className="fill-ink" />
      </g>
      <circle cx={CX} cy={CY} r={6} className="fill-ink" />
      <circle cx={CX} cy={CY} r={2.2} className="fill-paper" />
      <text x={CX - R} y={CY + 11} textAnchor="middle" className="fill-ink-3 text-[10px]">
        0
      </text>
      <text x={CX + R} y={CY + 11} textAnchor="middle" className="fill-ink-3 text-[10px]">
        100
      </text>
    </svg>
  );
}

function Change({ now, before, text }: { now: number; before: number | null; text: (points: string) => string }) {
  const { locale } = useI18n();
  if (before === null) return null;
  const points = (now - before) * 100;
  const steady = Math.abs(points) < STEADY;
  const Icon = steady ? Minus : points > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = steady ? "text-ink-3" : points > 0 ? "text-green-ink" : "text-route-ink";
  const shown = formatNumber(locale, Math.abs(points), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <span className={`block text-caption tabular-nums ${tone}`}>
      <Icon className="mr-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
      {text(steady ? "0" : `${points > 0 ? "+" : "−"}${shown}`)}
    </span>
  );
}

export function Gauges() {
  const { t, locale } = useI18n();
  const g = t.board.gauges;
  const board = useBoard();
  const live = useLive();
  const num = (v: number) => formatNumber(locale, v);

  return (
    <section data-tour="gauges" aria-labelledby="gauges-title" className="min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="gauges-title" className="panel-title">
            {g.title}
          </h2>
          <p className="panel-note">{g.note}</p>
        </div>
        <p className="flex items-center gap-4 text-caption text-ink-2">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[3px] w-4 rounded-[1px] bg-ink" />
            {g.legendNow}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-[3px] rounded-[1px] bg-ink" />
            {g.legendBefore}
          </span>
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-line bg-line lg:grid-cols-4">
        {board.gauges.map((reading: GaugeReading) => {
          const copy = g.dials[reading.key];
          // The register count moves every few seconds; the live feed keeps the coverage dial current.
          const part = reading.key === "coverage" && live.counts ? Math.max(reading.part, live.counts.register) : reading.part;
          const share = reading.whole > 0 ? Math.min(1, part / reading.whole) : 0;
          return (
            <li key={reading.key} className="min-w-0 bg-paper">
              <Link href={STAGE[reading.key].href} className="flex h-full flex-col items-center px-3 pb-4 pt-4 text-center transition-colors duration-100 hover:bg-hover sm:px-4">
                <span className="min-h-[2.5em] text-body-sm font-medium leading-5 text-ink">{copy.label}</span>
                <span className="mt-2 flex w-full justify-center">
                  <Dial share={share} before={reading.before} arc={STAGE[reading.key].arc} />
                </span>
                <span className="mt-1 text-[26px] font-semibold leading-8 text-ink tabular-nums">{reading.whole > 0 ? formatShare(locale, share) : "–"}</span>
                <span className="mt-0.5 text-caption text-ink-2 tabular-nums">{fill(copy.detail, { part: num(part), whole: num(reading.whole) })}</span>
                <span className="mt-1.5">
                  <Change now={share} before={reading.before} text={(points) => fill(g.change, { points })} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-caption text-ink-3">{g.why}</p>
    </section>
  );
}
