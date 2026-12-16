import Link from "next/link";
import type { ReactNode } from "react";
import { Meter, toneText, type Tone } from "@/components/ui/tone";
import { InfoTip } from "@/components/ui/tooltip";
import { hatchStyle } from "@/lib/hatch";

/**
 * Key figures as separate cards. Each card leads with its label and number, then a small chart
 * that says what the number is made of, so a figure never stands on its own. Every card spans three
 * rows of this grid (label, figure, chart) through subgrid, so in a row of cards the labels share
 * one height and the numbers share one line however the labels wrap.
 */
export function KeyFigures({ children, className = "", tour = "figures" }: { children: ReactNode; className?: string; tour?: string }) {
  return (
    <div data-tour={tour} className={`grid gap-5 sm:grid-cols-2 ${className}`}>
      {children}
    </div>
  );
}

export function KeyFigure({
  label,
  value,
  caption,
  tone,
  info,
  href,
  tour,
  className = "",
  children,
}: {
  label: string;
  value: ReactNode;
  caption?: ReactNode;
  tone?: Tone;
  /** One or two sentences that explain the figure, shown from an info button. */
  info?: string;
  /** The page that explains the figure; the whole card links there. */
  href?: string;
  /** Guided tour target. */
  tour?: string;
  className?: string;
  /** The chart under the number. */
  children?: ReactNode;
}) {
  const body = (
    <>
      {/* The right padding keeps the label clear of the info button in the corner. */}
      <p className="pr-5 text-body font-medium text-ink">{label}</p>
      <div className="mt-2">
        <p className={`tnum text-[30px]/[36px] font-semibold tracking-[-0.02em] sm:text-[34px]/[38px] ${tone ? toneText(tone) : "text-ink"}`}>{value}</p>
        {caption ? <p className="tnum mt-1 text-body text-ink-2">{caption}</p> : null}
      </div>
      {/* The third subgrid row stays so figures in one row align; it only takes space when it holds a chart. */}
      <div className={children ? "self-end pt-5" : ""}>{children}</div>
    </>
  );
  return (
    <div data-tour={tour} className={`group relative row-span-3 grid min-w-0 grid-rows-subgrid gap-y-0 rounded-[var(--radius-md)] border border-line-2 bg-paper ${className}`}>
      {href ? (
        <Link href={href} className="row-span-3 grid grid-rows-subgrid gap-y-0 rounded-[inherit] p-5 transition-[background-color,transform] duration-200 hover:bg-hover active:scale-[0.99] sm:p-6">
          {body}
        </Link>
      ) : (
        <div className="row-span-3 grid grid-rows-subgrid gap-y-0 p-5 sm:p-6">{body}</div>
      )}
      {info ? (
        <span className="absolute right-4 top-4 sm:right-5 sm:top-5">
          <InfoTip label={label}>{info}</InfoTip>
        </span>
      ) : null}
    </div>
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
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-[var(--radius-hairline)] bg-line" aria-hidden="true">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span key={p.label} className={`h-full ${p.fill}`} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-caption">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5 text-ink-2">
            <span className={`size-2 shrink-0 rounded-[var(--radius-hairline)] ${p.fill}`} aria-hidden="true" />
            {p.label}
            <span className="tnum font-medium text-ink">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Progress toward a total as a thick bar, with the share written beside it. */
export function ProgressLine({ value, label, tone = "good", note }: { value: number; label: string; tone?: Tone; note?: string }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <Meter value={value} tone={tone} height="h-2.5" className="flex-1" />
        <span className={`tnum text-body font-semibold ${toneText(tone)}`}>{label}</span>
      </div>
      {note ? <p className="mt-2 text-caption text-ink-2">{note}</p> : null}
    </div>
  );
}

/** Counts per day as small bars; the last bar is the day still under way. */
export function SparkBars({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <div className="flex h-10 items-end gap-1" aria-hidden="true">
        {values.map((v, i) => (
          <span
            key={i}
            className={`flex-1 rounded-t-[2px] ${i === values.length - 1 ? "bg-ink" : "bg-slate-light"}`}
            style={{ height: `${Math.max(6, (v / max) * 100)}%` }}
          />
        ))}
      </div>
      <p className="mt-2 text-caption text-ink-2">{label}</p>
    </div>
  );
}

/**
 * A bullet bar: the counted rate as a solid bar, the needed rate as an ink marker, and the
 * shortfall between them hatched in red and labelled, so the gap is the thing you see.
 */
export function BulletBar({
  actual,
  target,
  actualLabel,
  targetLabel,
  shortLabel,
  format,
}: {
  actual: number;
  target: number;
  actualLabel: string;
  targetLabel: string;
  /** Text under the shortfall; `{n}` is the gap. */
  shortLabel: string;
  format: (v: number) => string;
}) {
  const max = Math.max(1, actual, target) * 1.08;
  const pct = (v: number) => `${(v / max) * 100}%`;
  const short = target > actual;
  return (
    <div>
      <dl className="space-y-1.5 text-body">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="flex items-center gap-2 text-ink-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px] bg-slate" />
            {actualLabel}
          </dt>
          <dd className="tnum font-semibold text-ink">{format(actual)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="flex items-center gap-2 text-ink-2">
            <span aria-hidden="true" className="h-3 w-0.5 shrink-0 bg-ink" />
            {targetLabel}
          </dt>
          <dd className="tnum font-semibold text-ink">{format(target)}</dd>
        </div>
      </dl>
      <div className="relative mt-4 h-4 rounded-[var(--radius-hairline)] bg-sheet" aria-hidden="true">
        <span className={`absolute inset-y-0 left-0 rounded-[var(--radius-hairline)] ${short ? "bg-slate" : "bg-ink"}`} style={{ width: pct(actual) }} />
        {short ? <span className="absolute inset-y-0 rounded-r-[var(--radius-hairline)]" style={{ left: pct(actual), width: pct(target - actual), ...hatchStyle("var(--color-route)") }} /> : null}
        <span className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-ink" style={{ left: pct(target) }} />
      </div>
      {short ? (
        <p className="tnum mt-2 text-right text-body font-semibold text-route-ink" style={{ paddingRight: `calc(100% - ${pct(target)})` }}>
          {shortLabel.replace("{n}", format(target - actual))}
        </p>
      ) : null}
    </div>
  );
}
