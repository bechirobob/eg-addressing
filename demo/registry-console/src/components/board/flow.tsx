"use client";

// Where requests came from and what became of them, as ribbons from each source to each outcome.
// Ribbons take the outcome's colour (green issued, blue still open, red refused, grey closed); hovering one isolates it. Very
// small nodes are drawn at a minimum height so their labels stay readable.

import { useMemo, useState } from "react";
import { useWidth } from "@/components/charts/use-width";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import type { FlowLink, FlowOutcome, FlowSource } from "@/lib/data/board";

const HEIGHT = 330;
const MIN_NODE = 14;
/** Room between nodes; with MIN_NODE it keeps one-line labels from touching. */
const GAP = 12;
const BAR = 6;
const OUTCOMES: FlowOutcome[] = ["issued", "open", "rejected", "closed"];
const OUTCOME_COLOUR: Record<FlowOutcome, string> = {
  issued: "var(--color-green)",
  open: "var(--color-blue)",
  rejected: "var(--color-route)",
  closed: "var(--color-slate-light)",
};

interface Node<K> {
  key: K;
  total: number;
  y: number;
  h: number;
}

/** Stacks nodes top to bottom with gaps, keeping each at least MIN_NODE tall. */
function stack<K>(entries: [K, number][]): Node<K>[] {
  const room = HEIGHT - GAP * (entries.length - 1);
  const sum = entries.reduce((a, [, n]) => a + n, 0) || 1;
  let fixed = entries.filter(([, n]) => (n / sum) * room < MIN_NODE);
  let k = (room - fixed.length * MIN_NODE) / Math.max(1, sum - fixed.reduce((a, [, n]) => a + n, 0));
  // A second pass catches nodes pushed under the minimum by the first.
  fixed = entries.filter(([, n]) => n * k < MIN_NODE);
  k = (room - fixed.length * MIN_NODE) / Math.max(1, sum - fixed.reduce((a, [, n]) => a + n, 0));
  let y = 0;
  return entries.map(([key, total]) => {
    const h = Math.max(MIN_NODE, total * k);
    const node = { key, total, y, h };
    y += h + GAP;
    return node;
  });
}

export function Flow({ links }: { links: FlowLink[] }) {
  const { t, locale } = useI18n();
  const f = t.board.flow;
  const [ref, width] = useWidth<HTMLDivElement>(480);
  const [active, setActive] = useState<string | null>(null);

  const model = useMemo(() => {
    const bySource = new Map<FlowSource, number>();
    const byOutcome = new Map<FlowOutcome, number>();
    for (const l of links) {
      bySource.set(l.source, (bySource.get(l.source) ?? 0) + l.n);
      byOutcome.set(l.outcome, (byOutcome.get(l.outcome) ?? 0) + l.n);
    }
    const sources = stack([...bySource.entries()].sort((a, b) => b[1] - a[1]));
    const outcomes = stack(OUTCOMES.filter((o) => byOutcome.has(o)).map((o) => [o, byOutcome.get(o) ?? 0] as [FlowOutcome, number]));
    const total = links.reduce((a, l) => a + l.n, 0);
    // Offsets inside each node as ribbons are laid in: sources by outcome order, outcomes by source order.
    const sourceUsed = new Map<FlowSource, number>();
    const outcomeUsed = new Map<FlowOutcome, number>();
    const ribbons = [];
    for (const s of sources) {
      for (const o of outcomes) {
        const link = links.find((l) => l.source === s.key && l.outcome === o.key);
        if (!link || !link.n) continue;
        const hs = (link.n / s.total) * s.h;
        const ho = (link.n / o.total) * o.h;
        const ys = s.y + (sourceUsed.get(s.key) ?? 0);
        const yo = o.y + (outcomeUsed.get(o.key) ?? 0);
        sourceUsed.set(s.key, (sourceUsed.get(s.key) ?? 0) + hs);
        outcomeUsed.set(o.key, (outcomeUsed.get(o.key) ?? 0) + ho);
        ribbons.push({ id: `${s.key}>${o.key}`, source: s.key, outcome: o.key, n: link.n, ys, hs, yo, ho });
      }
    }
    return { sources, outcomes, ribbons, total };
  }, [links]);

  const x0 = BAR;
  const x1 = Math.max(x0 + 40, width - BAR);
  const mid = (x0 + x1) / 2;
  const focused = model.ribbons.find((r) => r.id === active);

  return (
    <section data-tour="flow" aria-labelledby="flow-title" className="min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="flow-title" className="panel-title">
          {f.title}
        </h2>
        <p className="text-caption text-ink-3">{fill(f.total, { n: formatNumber(locale, model.total) })}</p>
      </div>
      <p className="mt-1 text-body-sm text-ink-3">{f.note}</p>

      {/* Phones get one split bar per source; wider screens get the ribbons. The bars stay in the
          accessibility tree everywhere, so the figures are readable without a pointer. */}
      <ul className="mt-4 space-y-3 sm:sr-only">
        {model.sources.map((s) => {
          const parts = OUTCOMES.map((o) => ({ o, n: model.ribbons.find((r) => r.source === s.key && r.outcome === o)?.n ?? 0 })).filter((x) => x.n);
          return (
            <li key={s.key}>
              <p className="flex items-baseline justify-between gap-3 text-body-sm">
                <span className="font-semibold text-ink">{f.sources[s.key]}</span>
                <span className="tabular-nums text-ink-3">{formatNumber(locale, s.total)}</span>
              </p>
              <span className="mt-1 flex h-2 gap-px overflow-hidden rounded-[2px]" aria-hidden>
                {parts.map((x) => (
                  <span key={x.o} style={{ flexGrow: x.n, background: OUTCOME_COLOUR[x.o] }} />
                ))}
              </span>
              <span className="sr-only">{parts.map((x) => `${f.outcomes[x.o]}: ${formatNumber(locale, x.n)}`).join(", ")}</span>
            </li>
          );
        })}
      </ul>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2 sm:hidden" aria-hidden>
        {model.outcomes.map((o) => (
          <li key={o.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px]" style={{ background: OUTCOME_COLOUR[o.key] }} />
            {f.outcomes[o.key]} <span className="tabular-nums text-ink-3">{formatShare(locale, o.total / Math.max(1, model.total))}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 hidden grid-cols-[max-content_minmax(0,1fr)_max-content] gap-x-3 sm:grid" aria-hidden>
        <ul className="relative" style={{ height: HEIGHT }}>
          {model.sources.map((s) => (
            <li key={s.key} className="absolute right-0 whitespace-nowrap text-right text-body-sm leading-5" style={{ top: s.y + s.h / 2, transform: "translateY(-50%)" }}>
              <span className="font-semibold text-ink">{f.sources[s.key]}</span> <span className="tabular-nums text-ink-3">{formatNumber(locale, s.total)}</span>
            </li>
          ))}
          {/* The labels above are placed by hand; this invisible copy gives the column its width. */}
          {model.sources.map((s) => (
            <li key={`size-${s.key}`} className="invisible h-0 overflow-hidden whitespace-nowrap text-body-sm">
              <span className="font-semibold">{f.sources[s.key]}</span> {formatNumber(locale, s.total)}
            </li>
          ))}
        </ul>
        <div ref={ref} className="relative min-w-0" style={{ height: HEIGHT }}>
          <svg width={width} height={HEIGHT} className="block overflow-visible">
            {model.ribbons.map((r) => (
              <path
                key={r.id}
                d={`M${x0},${r.ys}C${mid},${r.ys} ${mid},${r.yo} ${x1},${r.yo}L${x1},${r.yo + r.ho}C${mid},${r.yo + r.ho} ${mid},${r.ys + r.hs} ${x0},${r.ys + r.hs}Z`}
                fill={OUTCOME_COLOUR[r.outcome]}
                fillOpacity={active ? (active === r.id ? 0.5 : 0.06) : 0.2}
                className="transition-[fill-opacity] duration-200"
                onPointerEnter={() => setActive(r.id)}
                onPointerLeave={() => setActive(null)}
              />
            ))}
            {model.sources.map((s) => (
              <rect key={s.key} x={0} y={s.y} width={BAR} height={s.h} rx={1} className="fill-ink" />
            ))}
            {model.outcomes.map((o) => (
              <rect key={o.key} x={x1} y={o.y} width={BAR} height={o.h} rx={1} fill={OUTCOME_COLOUR[o.key]} />
            ))}
          </svg>
          {focused ? (
            <p className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1 whitespace-nowrap rounded-[var(--radius-sm)] bg-ink px-2 py-1 text-caption font-medium tabular-nums text-paper shadow-[var(--shadow-float)]">
              {f.sources[focused.source]} → {f.outcomes[focused.outcome]}: {formatNumber(locale, focused.n)}
            </p>
          ) : null}
        </div>
        <ul className="relative" style={{ height: HEIGHT }}>
          {model.outcomes.map((o) => (
            <li key={o.key} className="absolute left-0 whitespace-nowrap text-body-sm leading-5" style={{ top: o.y + o.h / 2, transform: "translateY(-50%)" }}>
              <span className="font-semibold text-ink">{f.outcomes[o.key]}</span>{" "}
              <span className="tabular-nums text-ink-3">{formatShare(locale, o.total / Math.max(1, model.total))}</span>
            </li>
          ))}
          {model.outcomes.map((o) => (
            <li key={`size-${o.key}`} className="invisible h-0 overflow-hidden whitespace-nowrap text-body-sm">
              <span className="font-semibold">{f.outcomes[o.key]}</span> {formatShare(locale, o.total / Math.max(1, model.total))}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
