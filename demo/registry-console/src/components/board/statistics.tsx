"use client";

// The register in numbers: one tab per stage of an address's path, each with today's count and
// how it compares with the same time last week, over a daily bar chart of the chosen stage. Each
// stage keeps its colour everywhere in the console. Today's bar is lighter because the day is
// still running, and the dashed line is the average of the seven complete days before each bar.

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatDate, formatNumber } from "@/i18n/config";
import type { StatDay, StatKey } from "@/lib/data/board";
import { useBoard } from "./board-data";

/** The tabs, in their fixed colour order. */
const STAT_KEYS: StatKey[] = ["added", "received", "visits", "decisions"];
const RANGES = [30, 90] as const;
type Range = (typeof RANGES)[number];

/** The stage colours, in the fixed order of the tabs. */
const STAGE: Record<StatKey, { fill: string; swatch: string; bar: string }> = {
  added: { fill: "var(--color-green)", swatch: "bg-green", bar: "bg-green" },
  received: { fill: "var(--color-blue)", swatch: "bg-blue", bar: "bg-blue" },
  visits: { fill: "var(--color-teal)", swatch: "bg-teal", bar: "bg-teal" },
  decisions: { fill: "var(--color-magenta)", swatch: "bg-magenta", bar: "bg-magenta" },
};

const PAD = { top: 12, right: 8, bottom: 26, left: 44 };
const FLAT = 0.005;

/** Three round steps that cover the largest value. */
function ticks(max: number): number[] {
  const rough = Math.max(1, max) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough;
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

/** A bar with rounded top corners, anchored square on the baseline. */
function barPath(x: number, y: number, w: number, base: number) {
  const h = base - y;
  if (h <= 0 || w <= 0) return "";
  const r = Math.min(2, w / 2, h);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

const dayDate = (day: string) => new Date(`${day}T12:00:00Z`);

export function Statistics() {
  const { t, locale } = useI18n();
  const s = t.board.stats;
  const board = useBoard();
  const live = useLive();
  const counts = live.counts;
  const [stage, setStage] = useState<StatKey>("added");
  const [range, setRange] = useState<Range>(30);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const chartId = useId();
  const num = (v: number) => formatNumber(locale, v);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The live poll carries today's counts for three stages; it is fresher than the board's refresh.
  const days: StatDay[] = useMemo(() => {
    const all = board.stats.days;
    if (!all.length || !counts) return all;
    const last = all[all.length - 1];
    const today = { ...last, added: Math.max(last.added, counts.addedToday), received: Math.max(last.received, counts.receivedToday), visits: Math.max(last.visits, counts.visitsToday) };
    return [...all.slice(0, -1), today];
  }, [board.stats.days, counts]);

  const todayOf = (key: StatKey) => days[days.length - 1]?.[key] ?? 0;

  const series = useMemo(() => {
    const values = days.map((d) => d[stage]);
    // Average of the seven complete days before each bar; today never feeds an average.
    const averages = values.map((_, i) => {
      const from = Math.max(0, i - 7);
      const window = values.slice(from, i);
      return window.length === 7 ? window.reduce((a, b) => a + b, 0) / 7 : null;
    });
    const start = Math.max(0, values.length - range);
    return days.slice(start).map((d, i) => ({ day: d.day, value: values[start + i], average: averages[start + i] }));
  }, [days, stage, range]);

  const complete = series.slice(0, -1);
  const total = series.reduce((a, p) => a + p.value, 0);
  const mean = complete.length ? complete.reduce((a, p) => a + p.value, 0) / complete.length : 0;
  const busiest = complete.reduce<(typeof complete)[number] | null>((best, p) => (!best || p.value > best.value ? p : best), null);

  const height = width && width < 480 ? 190 : 240;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const scale = ticks(Math.max(1, ...series.map((p) => Math.max(p.value, p.average ?? 0))));
  const yMax = scale[scale.length - 1];
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const base = PAD.top + plotH;
  const step = series.length ? plotW / series.length : 0;
  const gap = step > 6 ? 2 : step > 3 ? 1 : 0;
  const barW = Math.max(1, step - gap);
  const x = (i: number) => PAD.left + i * step + gap / 2;
  const labelEvery = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(plotW / 84))));
  const averagePath = series
    .map((p, i) => (p.average === null || i === series.length - 1 ? null : `${x(i) + barW / 2},${y(p.average)}`))
    .reduce<string[]>((parts, point, i, all) => {
      if (point) parts.push(`${parts.length && all[i - 1] ? "L" : "M"}${point}`);
      return parts;
    }, [])
    .join("");

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left - PAD.left) / step);
    setHover(i >= 0 && i < series.length ? i : null);
  };

  const hovered = hover === null ? null : series[hover];
  const stageName = s.metrics[stage];
  const fmtDay = (day: string, long = false) => formatDate(locale, dayDate(day), long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });

  return (
    <section data-tour="stats" aria-labelledby="stats-title" className="min-w-0 overflow-hidden rounded-[var(--radius-md)] border border-line bg-paper">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-5 sm:p-6">
        <div className="min-w-0">
          <h2 id="stats-title" className="panel-title">
            {s.title}
          </h2>
          <p className="panel-note">{s.note}</p>
        </div>
        <div data-tour="stats-range" role="group" aria-label={s.range} className="inline-flex h-8 shrink-0 items-center rounded-[var(--radius-sm)] bg-sheet p-0.5 ring-1 ring-line">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={`h-7 rounded-[var(--radius-tag)] px-2.5 text-caption font-medium tabular-nums transition-colors duration-150 ${
                range === r ? "bg-paper text-ink shadow-[var(--shadow-press)] ring-1 ring-line" : "text-ink-2 hover:text-ink"
              }`}
            >
              {fill(s.days, { n: r })}
            </button>
          ))}
        </div>
      </div>

      <div data-tour="stats-tabs" role="tablist" aria-label={s.tabs} className="grid grid-cols-2 gap-px border-y border-line bg-line lg:grid-cols-4">
        {STAT_KEYS.map((key) => {
          const active = key === stage;
          const today = todayOf(key);
          const before = board.stats.lastWeek[key];
          const change = before ? (today - before) / before : null;
          const flat = change !== null && Math.abs(change) < FLAT;
          const tone = change === null || flat ? "text-ink-3" : change > 0 ? "text-green-ink" : "text-route-ink";
          const Icon = change === null || flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={chartId}
              onClick={() => setStage(key)}
              className={`relative min-w-0 px-5 py-4 text-left transition-colors duration-150 sm:px-6 ${active ? "bg-paper" : "bg-sheet/70 hover:bg-hover"}`}
            >
              <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] transition-opacity duration-200 ${STAGE[key].bar} ${active ? "opacity-100" : "opacity-0"}`} />
              <span className={`flex items-start gap-2 text-body-sm font-medium ${active ? "text-ink" : "text-ink-2"}`}>
                <span aria-hidden="true" className={`mt-[5px] size-2 shrink-0 rounded-[var(--radius-hairline)] ${STAGE[key].swatch}`} />
                <span className="min-w-0">{s.metrics[key]}</span>
              </span>
              <span className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-[26px]/[32px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{num(today)}</span>
                <span className="text-body-sm text-ink-3">{s.today}</span>
              </span>
              <span className={`mt-1 flex items-start gap-1 text-caption ${tone}`}>
                <Icon className="mt-[3px] size-3 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {change === null
                    ? s.noLastWeek
                    : fill(s.vsLastWeek, { share: formatNumber(locale, change, { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }), n: num(before) })}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div id={chartId} role="tabpanel" aria-label={stageName} className="p-5 sm:p-6">
        <div ref={wrap} className="relative w-full" style={{ height }}>
          {width ? (
            <svg width={width} height={height} className="block" role="img" aria-label={`${stageName}: ${fill(s.summary, { total: num(total), n: range, avg: num(Math.round(mean)), date: busiest ? fmtDay(busiest.day) : "–", max: num(busiest?.value ?? 0) })}`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
              {scale.map((v) => (
                <g key={v}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-line-2" : "stroke-line"} strokeWidth={1} />
                  <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="fill-ink-3 text-[11px] tabular-nums">
                    {num(v)}
                  </text>
                </g>
              ))}
              {hovered && hover !== null ? <rect x={PAD.left + hover * step} y={PAD.top} width={step} height={plotH} className="fill-ink/[0.05]" /> : null}
              {series.map((p, i) => (
                <path key={p.day} d={barPath(x(i), y(p.value), barW, base)} fill={STAGE[stage].fill} opacity={i === series.length - 1 ? 0.4 : hover === null || hover === i ? 1 : 0.55} />
              ))}
              {averagePath ? <path d={averagePath} fill="none" className="stroke-ink" strokeWidth={1.5} strokeDasharray="4 3" strokeLinejoin="round" /> : null}
              {series.map((p, i) =>
                i % labelEvery === 0 || i === series.length - 1 ? (
                  <text key={`l-${p.day}`} x={x(i) + barW / 2} y={height - 8} textAnchor={i === series.length - 1 ? "end" : "middle"} className="fill-ink-3 text-[11px]">
                    {i === series.length - 1 ? s.today : fmtDay(p.day)}
                  </text>
                ) : null,
              )}
            </svg>
          ) : null}
          {hovered && hover !== null ? (
            <div
              className="pointer-events-none absolute top-0 z-10 w-max rounded-[var(--radius-sm)] bg-ink px-2.5 py-2 text-caption text-paper shadow-[var(--shadow-float)]"
              style={{ left: Math.min(Math.max(0, x(hover) + barW / 2 - 70), Math.max(0, width - 150)) }}
            >
              <p className="font-medium">{fmtDay(hovered.day, true)}</p>
              <p className="tabular-nums">
                {stageName}: {num(hovered.value)}
                {hover === series.length - 1 ? ` (${s.soFar})` : ""}
              </p>
              {hovered.average !== null && hover !== series.length - 1 ? <p className="tabular-nums text-paper/75">{fill(s.tooltipAverage, { n: num(Math.round(hovered.average)) })}</p> : null}
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-caption text-ink-2">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-2.5 w-2 rounded-t-[2px] ${STAGE[stage].swatch}`} />
            {stageName}
          </span>
          <span className="flex items-center gap-1.5">
            <svg aria-hidden="true" width="18" height="6" className="overflow-visible">
              <line x1="0" x2="18" y1="3" y2="3" className="stroke-ink" strokeWidth={1.5} strokeDasharray="4 3" />
            </svg>
            {s.average}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-2.5 w-2 rounded-t-[2px] opacity-40 ${STAGE[stage].swatch}`} />
            {`${s.today}, ${s.soFar}`}
          </span>
        </div>
        <p className="mt-3 max-w-[72ch] text-body text-ink-2 tabular-nums">
          {fill(s.summary, { total: num(total), n: range, avg: num(Math.round(mean)), date: busiest ? fmtDay(busiest.day) : "–", max: num(busiest?.value ?? 0) })}
        </p>

        <details className="group mt-3">
          <summary className="inline-flex cursor-pointer list-none items-center rounded-[var(--radius-xs)] text-body-sm font-medium text-ink underline-offset-4 hover:underline">{s.showTable}</summary>
          <div className="mt-3 max-h-72 overflow-auto rounded-[var(--radius-sm)] border border-line">
            <table className="w-full text-body-sm">
              <thead className="sticky top-0 bg-paper">
                <tr className="border-b border-line text-caption font-medium text-ink-3">
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    {s.day}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {stageName}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {s.average}
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {[...series].reverse().map((p, i) => (
                  <tr key={p.day} className="border-b border-line/70 last:border-0">
                    <td className="px-3 py-1.5 text-ink-2">
                      {fmtDay(p.day, true)}
                      {i === 0 ? ` (${s.soFar})` : ""}
                    </td>
                    <td className="px-3 py-1.5 text-right text-ink">{num(p.value)}</td>
                    <td className="px-3 py-1.5 text-right text-ink-2">{p.average === null || i === 0 ? "–" : num(Math.round(p.average))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
