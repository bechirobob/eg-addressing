import type { ReactNode } from "react";

/**
 * Status tones. Green is done or on pace, grey is in progress or informational, red is behind
 * or needs a person, and neutral is everything else. Yellow stays a fill for what changed.
 */
export type Tone = "good" | "info" | "alert" | "neutral";

const TAG: Record<Tone, string> = {
  good: "bg-field text-green-ink",
  info: "bg-sheet text-ink-2 ring-1 ring-inset ring-line-2",
  alert: "bg-route-soft text-route-ink",
  neutral: "bg-sheet text-ink-2 ring-1 ring-inset ring-line",
};

const BAR: Record<Tone, string> = {
  good: "bg-green",
  info: "bg-slate",
  alert: "bg-route",
  neutral: "bg-ink",
};

const TEXT: Record<Tone, string> = {
  good: "text-green-ink",
  info: "text-ink-2",
  alert: "text-route-ink",
  neutral: "text-ink",
};

export const toneText = (tone: Tone) => TEXT[tone];

export function Tag({ tone = "neutral", icon, children, className = "" }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-tag)] px-1.5 py-0.5 text-caption font-medium ${TAG[tone]} ${className}`}>
      {icon}
      {children}
    </span>
  );
}

/** A thin progress bar. Value is 0 to 1; the tone says whether the progress is good news. */
export function Meter({ value, tone = "good", className = "", height = "h-1.5" }: { value: number; tone?: Tone; className?: string; height?: string }) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <span className={`block overflow-hidden rounded-[var(--radius-hairline)] bg-line/70 ${height} ${className}`} aria-hidden="true">
      <span className={`block h-full rounded-[var(--radius-hairline)] ${BAR[tone]}`} style={{ width }} />
    </span>
  );
}
