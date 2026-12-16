import type { CSSProperties, ReactNode } from "react";

/**
 * Progress and level components for the console. Every bar keeps small square corners, the stage
 * colour of the work it counts and the number written beside it, so nothing is read from colour
 * or length alone.
 */

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/**
 * A level drawn as a row of upright dashes, lit up to the value. `before` places an ink marker on
 * the dash where the level stood earlier, so the distance between the marker and the lit edge is
 * the movement. Decorative: the caller writes the value next to it.
 */
export function DashMeter({ value, before = null, fill, count = 48, className = "" }: { value: number; before?: number | null; fill: string; count?: number; className?: string }) {
  const lit = Math.round(clamp(value) * count);
  const mark = before === null ? null : Math.min(count - 1, Math.max(0, Math.round(clamp(before) * count) - 1));
  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <div className="flex h-6 items-stretch gap-[3px]">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={`dash-rise min-w-0 flex-1 rounded-[1px] transition-colors duration-300 ${i < lit ? fill : "bg-line"}`}
            style={{ "--dash-delay": `${i * 14}ms` } as CSSProperties}
          />
        ))}
      </div>
      {mark === null ? null : (
        <span
          className="absolute -bottom-1.5 -top-1.5 w-[3px] -translate-x-1/2 rounded-[1px] bg-ink shadow-[0_0_0_2px_var(--color-paper)]"
          style={{ left: `${((mark + 0.5) / count) * 100}%` }}
        />
      )}
    </div>
  );
}

export interface Stage {
  key: string;
  label: ReactNode;
  value: number;
  /** Background class for the bar. */
  fill: string;
  /** Text class for the value when the stage needs attention. */
  tone?: string;
}

/**
 * Stages of one flow as horizontal bars: name on the left, the bar measured against the largest
 * stage, the count and its share of the whole on the right.
 */
export function StageBars({ stages, format, share }: { stages: Stage[]; format: (v: number) => string; share: (v: number) => string }) {
  const total = stages.reduce((sum, s) => sum + s.value, 0);
  const top = Math.max(1, ...stages.map((s) => s.value));
  return (
    <ul className="space-y-3">
      {stages.map((s) => (
        <li key={s.key} className="grid grid-cols-[minmax(0,1fr)_3.5rem_3rem] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3.5rem_3rem]">
          <span className="min-w-0 truncate text-body text-ink-2 sm:order-none">{s.label}</span>
          <span className="col-span-3 row-start-2 block h-5 overflow-hidden sm:h-6 rounded-[var(--radius-xs)] bg-line-soft sm:col-span-1 sm:row-start-auto">
            <span className={`bar-grow block h-full rounded-[var(--radius-xs)] ${s.fill}`} style={{ width: `${(s.value / top) * 100}%` }} />
          </span>
          <span className={`tnum text-right text-body font-semibold ${s.tone ?? "text-ink"}`}>{format(s.value)}</span>
          <span className="tnum text-right text-caption text-ink-3">{total ? share(s.value / total) : "–"}</span>
        </li>
      ))}
    </ul>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  /** What sits at the end of the row; defaults to the formatted value. */
  metric?: ReactNode;
  /** A second, quieter figure before the metric. */
  aside?: ReactNode;
}

/**
 * Ranked rows with a share bar drawn behind each label, measured against the largest row. Reads as
 * a list first and a chart second.
 */
export function BarList({ rows, fill, format, mono = false }: { rows: BarRow[]; fill: string; format: (v: number) => string; mono?: boolean }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3">
          <span className="relative flex h-8 min-w-0 flex-1 items-center">
            {r.value > 0 ? <span aria-hidden="true" className={`bar-grow absolute inset-y-0 left-0 rounded-[var(--radius-xs)] ${fill}`} style={{ width: `${(r.value / top) * 100}%` }} /> : null}
            <span className={`relative min-w-0 truncate px-2.5 text-body text-ink ${mono ? "font-mono text-[13px]" : ""}`}>{r.label}</span>
          </span>
          {r.aside ? <span className="tnum w-20 shrink-0 text-right text-caption text-ink-3">{r.aside}</span> : null}
          <span className="tnum w-16 shrink-0 text-right text-body font-medium text-ink">{r.metric ?? format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export interface Part {
  label: string;
  value: number;
  /** Background class for the part's segment and its legend swatch. */
  fill: string;
}

/** One bar split into its parts, with a legend that names each part and its number. */
export function SplitBar({ parts, format }: { parts: Part[]; format: (v: number) => string }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-5 gap-[2px] overflow-hidden rounded-[var(--radius-xs)] bg-line-soft" aria-hidden="true">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span key={p.label} className={`bar-grow h-full ${p.fill}`} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-body">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-ink-2">
            <span className={`size-2.5 shrink-0 rounded-[2px] ${p.fill}`} aria-hidden="true" />
            {p.label}
            <span className="tnum font-semibold text-ink">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Counts per hour of one day as columns, midnight to midnight. Hours still to come keep an empty
 * track so the day's shape is always the full width. Each column names its hour and count.
 */
export function HourColumns({ counts, now, fill, label }: { counts: number[]; now: number; fill: string; label: (hour: number, n: number) => string }) {
  const top = Math.max(1, ...counts);
  return (
    <div>
      <div className="flex h-24 items-end gap-[3px]">
        {counts.map((n, hour) => {
          const future = hour > now;
          return (
            <span key={hour} title={future ? undefined : label(hour, n)} className="flex h-full min-w-0 flex-1 items-end rounded-[1px] bg-line-soft">
              {future ? null : <span className={`bar-rise block w-full rounded-[1px] ${hour === now ? "bg-ink" : fill}`} style={{ height: `${Math.max(3, (n / top) * 100)}%` }} />}
            </span>
          );
        })}
      </div>
      <div className="tnum mt-1.5 grid grid-cols-4 text-caption text-ink-3" aria-hidden="true">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
      </div>
    </div>
  );
}

/** Short figures in one row, separated by rules: a strip, not a set of cards. */
export function StatStrip({ items, className = "" }: { items: { key: string; label: ReactNode; value: ReactNode; note?: ReactNode }[]; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-y-4 sm:flex sm:flex-wrap sm:divide-x sm:divide-line ${className}`}>
      {items.map((s) => (
        <div key={s.key} className="min-w-0 pr-4 sm:px-6 sm:first:pl-0 sm:last:pr-0">
          <dt className="text-caption text-ink-2">{s.label}</dt>
          <dd className="tnum mt-0.5 text-[22px]/7 font-semibold tracking-[-0.01em] text-ink">{s.value}</dd>
          {s.note ? <dd className="text-caption text-ink-3">{s.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
