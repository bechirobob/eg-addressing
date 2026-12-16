"use client";

// The register's size since the first record, carried forward as a dashed line at the national
// pace until it meets the number of mapped buildings. Actual is solid green, projected is dashed
// grey. The national line finishes before the slowest province does, so the sentence above the
// chart names that province and its own date as well.

import { useMemo, useState } from "react";
import { useWidth } from "@/components/charts/use-width";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatDate, formatNumber } from "@/i18n/config";
import { boardOrder, projectedArrival, sumPace } from "@/lib/board";
import type { RegisterDay } from "@/lib/data/board";
import { useBoard } from "./board-data";

const DAY_MS = 86_400_000;
/** The chart grows with its width between these, short enough to keep the provinces in view. */
const MIN_HEIGHT = 180;
const MAX_HEIGHT = 300;
const PAD = { top: 26, right: 12, bottom: 24, left: 12 };
/** The projection is drawn at most this far ahead; beyond it the line ends with its date. */
const MAX_AHEAD_DAYS = 3 * 365;

function dayTime(day: string) {
  return new Date(`${day}T12:00:00Z`).getTime();
}

export function RegisterLine({ days }: { days: RegisterDay[] }) {
  const { t, locale } = useI18n();
  const live = useLive();
  const board = useBoard();
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const height = Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, width * 0.4)));
  const [hover, setHover] = useState<number | null>(null);
  const l = t.board.line;

  const now = new Date(board.now);
  const nation = sumPace(board.pace);
  const current = live.counts?.register ?? nation.addresses;
  const arrival = projectedArrival({ ...nation, addresses: current }, now);
  const last = boardOrder(board.pace, now).at(-1);
  const lastAt = last ? projectedArrival(last, now) : null;
  const month = (date: Date) => formatDate(locale, date, { month: "long", year: "numeric" });
  const sentence =
    arrival && last
      ? fill(l.arrives, { date: month(arrival), province: last.name, last: lastAt ? month(lastAt) : t.board.departures.noDate })
      : l.never;

  const geometry = useMemo(() => {
    if (!days.length) return null;
    const start = dayTime(days[0].day);
    const today = now.getTime();
    const end = Math.min(today + MAX_AHEAD_DAYS * DAY_MS, Math.max(arrival ? arrival.getTime() : today, today + 30 * DAY_MS));
    const top = nation.buildings * 1.06;
    const innerW = Math.max(10, width - PAD.left - PAD.right);
    const innerH = height - PAD.top - PAD.bottom;
    const x = (time: number) => PAD.left + ((time - start) / (end - start)) * innerW;
    const y = (n: number) => PAD.top + innerH - (n / top) * innerH;

    const points = days.map((d) => [x(dayTime(d.day)), y(d.total)] as const);
    points.push([x(today), y(current)]);
    const actual = points.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
    const area = `${actual}L${x(today).toFixed(1)},${y(0).toFixed(1)}L${x(start).toFixed(1)},${y(0).toFixed(1)}Z`;
    const arriveAt = arrival ? Math.min(arrival.getTime(), end) : null;
    const target = nation.buildings * 0.98;
    // Where the dashed line stops: at the target, or part of the way there when the arrival is
    // further off than the chart reaches.
    const arriveY =
      arriveAt !== null && arrival ? y(current + ((target - current) * (arriveAt - today)) / Math.max(1, arrival.getTime() - today)) : null;
    const projected = arriveAt !== null && arriveY !== null ? `M${x(today).toFixed(1)},${y(current).toFixed(1)}L${x(arriveAt).toFixed(1)},${arriveY.toFixed(1)}` : null;

    // Month ticks, labelled with the year on January and on the first tick.
    const ticks: { x: number; label: string }[] = [];
    const cursor = new Date(start);
    cursor.setUTCDate(1);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    const months = (end - start) / (30 * DAY_MS);
    const every = months > 18 ? 3 : months > 9 ? 2 : 1;
    let first = true;
    while (cursor.getTime() < end) {
      if (cursor.getUTCMonth() % every === 0) {
        const withYear = first || cursor.getUTCMonth() === 0;
        ticks.push({ x: x(cursor.getTime()), label: formatDate(locale, cursor, withYear ? { month: "short", year: "numeric" } : { month: "short" }) });
        first = false;
      }
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return { x, y, actual, area, projected, ticks, todayX: x(today), targetY: y(nation.buildings), arriveX: arriveAt !== null ? x(arriveAt) : null, arriveY };
  }, [days, width, height, now, arrival, nation.buildings, current, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const hovered = hover !== null && geometry ? days[hover] : null;

  return (
    <section data-tour="line" aria-labelledby="line-title" className="min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <h2 id="line-title" className="panel-title">
        {l.title}
      </h2>
      <p className="mt-1 max-w-[72ch] text-body font-medium text-ink">{sentence}</p>
      <p className="mt-0.5 max-w-[72ch] text-body text-ink-3">{l.note}</p>

      <div ref={ref} className="relative mt-3" style={{ height }}>
        {geometry ? (
          <svg
            width={width}
            height={height}
            className="block overflow-visible"
            role="img"
            aria-label={`${l.title}. ${sentence}`}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const px = e.clientX - box.left;
              if (px > geometry.todayX + 4) return setHover(null);
              let best = 0;
              let bestD = Infinity;
              days.forEach((d, i) => {
                const dist = Math.abs(geometry.x(dayTime(d.day)) - px);
                if (dist < bestD) {
                  bestD = dist;
                  best = i;
                }
              });
              setHover(best);
            }}
            onPointerLeave={() => setHover(null)}
          >
            {/* The ceiling: every mapped building. */}
            <line x1={PAD.left} x2={width - PAD.right} y1={geometry.targetY} y2={geometry.targetY} className="stroke-ink-3" strokeDasharray="1 4" strokeLinecap="round" />
            <text x={PAD.left} y={geometry.targetY - 7} className="fill-ink-3 text-[11px] font-semibold">
              {l.all}
            </text>
            {/* Month ticks */}
            {geometry.ticks.map((tick) => (
              <g key={tick.x}>
                <line x1={tick.x} x2={tick.x} y1={height - PAD.bottom} y2={height - PAD.bottom + 4} className="stroke-line" />
                <text x={tick.x} y={height - 6} textAnchor="middle" className="fill-ink-3 text-[11px]">
                  {tick.label}
                </text>
              </g>
            ))}
            <line x1={PAD.left} x2={width - PAD.right} y1={height - PAD.bottom} y2={height - PAD.bottom} className="stroke-line" />
            {/* Actual */}
            <path d={geometry.area} className="fill-field" />
            <path d={geometry.actual} fill="none" className="stroke-green" strokeWidth={2} strokeLinejoin="round" />
            {/* Projected */}
            {geometry.projected ? <path d={geometry.projected} fill="none" className="stroke-ink-3" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" /> : null}
            {geometry.arriveX !== null && geometry.arriveY !== null ? <circle cx={geometry.arriveX} cy={geometry.arriveY} r={4} className="fill-paper stroke-ink" strokeWidth={2} /> : null}
            {/* Today */}
            <line x1={geometry.todayX} x2={geometry.todayX} y1={PAD.top - 8} y2={height - PAD.bottom} className="stroke-ink-3" strokeWidth={1} />
            <text x={geometry.todayX + 6} y={PAD.top - 12} className="fill-ink-2 text-[11px] font-semibold">
              {l.today}
            </text>
            <circle cx={geometry.todayX} cy={geometry.y(current)} r={4} className="fill-green" />
            {/* Hover readout */}
            {hovered ? (
              <g>
                <line x1={geometry.x(dayTime(hovered.day))} x2={geometry.x(dayTime(hovered.day))} y1={PAD.top} y2={height - PAD.bottom} className="stroke-ink-2" strokeDasharray="2 3" />
                <circle cx={geometry.x(dayTime(hovered.day))} cy={geometry.y(hovered.total)} r={3.5} className="fill-ink" />
              </g>
            ) : null}
          </svg>
        ) : null}
        {hovered ? (
          <p className="pointer-events-none absolute left-3 top-6 rounded-[var(--radius-sm)] bg-sheet px-2 py-1 text-caption font-semibold tabular-nums text-ink">
            {fill(l.readout, { date: formatDate(locale, `${hovered.day}T12:00:00Z`, { day: "numeric", month: "short" }), n: formatNumber(locale, hovered.total) })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
