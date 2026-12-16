"use client";

// Service meters: four shares that say how well the register is working, each read over the last
// 30 days with an ink marker where it stood in the 30 days before. Every meter takes the colour of
// the stage it measures and opens the page behind it. Higher is better on all four, so a rise is
// written in green and a fall in red beside the figure.

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { useLive } from "@/components/live/live-provider";
import { DashMeter } from "@/components/ui/progress";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import type { GaugeKey, GaugeReading } from "@/lib/data/board";
import { useBoard } from "./board-data";

const STAGE: Record<GaugeKey, { fill: string; href: string }> = {
  coverage: { fill: "bg-green", href: "/places" },
  precision: { fill: "bg-teal", href: "/field" },
  settled: { fill: "bg-blue", href: "/requests" },
  firstTry: { fill: "bg-magenta", href: "/review" },
};

/** A move of less than one percentage point in 30 days is noise, so it reads as steady. */
const STEADY = 1;

function Change({ now, before, text, steadyText }: { now: number; before: number | null; text: (points: string) => string; steadyText: string }) {
  const { locale } = useI18n();
  if (before === null) return null;
  const points = (now - before) * 100;
  const steady = Math.abs(points) < STEADY;
  const Icon = steady ? Minus : points > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = steady ? "text-ink-3" : points > 0 ? "text-green-ink" : "text-route-ink";
  const shown = formatNumber(locale, Math.abs(points), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <span className={`whitespace-nowrap text-caption font-medium tabular-nums ${tone}`}>
      <Icon className="mr-0.5 inline size-3.5 align-[-2px]" aria-hidden="true" />
      {steady ? steadyText : text(`${points > 0 ? "+" : "−"}${shown}`)}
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
            <span aria-hidden="true" className="flex h-3 gap-[2px]">
              <span className="w-[3px] rounded-[1px] bg-ink-3" />
              <span className="w-[3px] rounded-[1px] bg-ink-3" />
              <span className="w-[3px] rounded-[1px] bg-ink-3" />
              <span className="w-[3px] rounded-[1px] bg-line" />
            </span>
            {g.legendNow}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-4 w-[3px] rounded-[1px] bg-ink" />
            {g.legendBefore}
          </span>
        </p>
      </div>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {board.gauges.map((reading: GaugeReading) => {
          const copy = g.dials[reading.key];
          // The register count moves every few seconds; the live feed keeps the coverage meter current.
          const part = reading.key === "coverage" && live.counts ? Math.max(reading.part, live.counts.register) : reading.part;
          const share = reading.whole > 0 ? Math.min(1, part / reading.whole) : 0;
          const shareText = reading.whole > 0 ? formatShare(locale, share) : "–";
          return (
            <li key={reading.key} className="min-w-0">
              <Link
                href={STAGE[reading.key].href}
                aria-label={`${copy.label}: ${shareText}`}
                className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 rounded-[var(--radius-sm)] px-2 py-4 transition-colors duration-100 hover:bg-hover lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_4.5rem_minmax(0,11rem)] lg:gap-x-6"
              >
                <span className="min-w-0">
                  <span className="block text-body font-medium text-ink">{copy.label}</span>
                  <span className="block text-caption text-ink-2 tabular-nums">{fill(copy.detail, { part: num(part), whole: num(reading.whole) })}</span>
                </span>
                <span className="text-right text-[22px] font-semibold leading-7 text-ink tabular-nums lg:order-3">{shareText}</span>
                <DashMeter value={share} before={reading.before} fill={STAGE[reading.key].fill} className="col-span-2 lg:order-2 lg:col-span-1" />
                <span className="col-span-2 lg:order-4 lg:col-span-1 lg:text-right">
                  <Change now={share} before={reading.before} text={(points) => fill(g.change, { points })} steadyText={g.steady} />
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
