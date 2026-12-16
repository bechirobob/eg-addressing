"use client";

import { ArrowUpRight, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber } from "@/i18n/config";
import { spring } from "@/lib/motion";
import { vocab } from "@/lib/vocab";
import { MapLegend } from "./map-legend";
import { REGISTER, REQUEST, VISIT } from "./palette";
import { PLACE_KEYS, type PlaceKey } from "./places";
import { ALL_LAYERS, RegistryMap, ZOOM, type Layers, type MapStatus, type MapView, type Selection } from "./registry-map";
import { withBase } from "@/lib/base-path";

interface Summary {
  kind: "record" | "request";
  ref: string;
  label: string;
  state: string;
  codeState: string | null;
  district: string;
  recordType: string | null;
  updatedAt: string;
  version: number | null;
  source: string | null;
}

const LAYER_KEYS: (keyof Layers)[] = ["areas", "addresses", "requests", "visits", "buildings", "grid", "pulses"];

function Swatch({ layer }: { layer: keyof Layers }) {
  const dot = (fill: string, ring: string) => <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: fill, boxShadow: `inset 0 0 0 1.5px ${ring}` }} />;
  switch (layer) {
    case "areas":
      return <span aria-hidden="true" className="h-2.5 w-3.5 bg-seq-4" />;
    case "addresses":
      return dot(REGISTER, REGISTER);
    case "requests":
      return dot(REQUEST, REQUEST);
    case "visits":
      return dot(VISIT, VISIT);
    case "buildings":
      return <span aria-hidden="true" className="h-2.5 w-3.5 border border-ink bg-ink/10" />;
    case "grid":
      return <span aria-hidden="true" className="size-2.5 border border-ink/40 [background:linear-gradient(var(--color-ink)_0_0)_center/1px_100%_no-repeat]" />;
    case "pulses":
      return <span aria-hidden="true" className="size-2.5 rounded-full border-2 border-ink-2" />;
  }
}

/** Which layers are drawn at this zoom, so the panel can say why a ticked layer is not showing yet. */
function visibleFrom(layer: keyof Layers): number {
  if (layer === "addresses" || layer === "requests" || layer === "visits") return ZOOM.points;
  if (layer === "buildings") return ZOOM.buildings;
  if (layer === "grid") return ZOOM.outlines;
  return 0;
}

export function MapExplorer({ areas, initialView }: { areas: [string, number][]; initialView: MapView | null }) {
  const { t, locale } = useI18n();
  const m = t.map;
  const [layers, setLayers] = useState<Layers>(ALL_LAYERS);
  const [place, setPlace] = useState<PlaceKey | undefined>(initialView ? undefined : "malabo");
  const [status, setStatus] = useState<MapStatus>({ zoom: initialView?.zoom ?? 13, loading: false, failed: false, truncated: null });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [summary, setSummary] = useState<{ state: "loading" | "ready" | "failed"; data?: Summary } | null>(null);
  const urlTimer = useRef<number | undefined>(undefined);

  // Keeps the view in the address bar, so a link or a reload opens the same spot.
  const onView = (v: MapView) => {
    window.clearTimeout(urlTimer.current);
    urlTimer.current = window.setTimeout(() => {
      window.history.replaceState(window.history.state, "", withBase(`/map?at=${v.lat.toFixed(5)},${v.lng.toFixed(5)},${v.zoom}`));
    }, 400);
  };

  useEffect(() => {
    if (!selection) {
      setSummary(null);
      return;
    }
    const controller = new AbortController();
    setSummary({ state: "loading" });
    fetch(withBase(`/api/map/summary?kind=${selection.kind}&id=${selection.id}`), { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: Summary) => setSummary({ state: "ready", data }))
      .catch((error: Error) => {
        if (error.name !== "AbortError") setSummary({ state: "failed" });
      });
    return () => controller.abort();
  }, [selection]);

  const zoom = status.zoom;
  const hint = zoom < ZOOM.points ? m.hints.points : zoom < ZOOM.buildings ? m.hints.buildings : zoom < ZOOM.spots ? m.hints.grid : null;

  return (
    <div className="mt-5 grid min-w-0 gap-5 lg:h-[calc(100dvh-13rem)] lg:min-h-[560px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div data-tour="map-canvas" className="relative h-[62dvh] min-h-[380px] overflow-hidden rounded-[var(--radius-md)] border border-line lg:h-auto">
        <RegistryMap
          areas={areas}
          label={m.label}
          place={place}
          initialView={initialView}
          explore
          layers={layers}
          selection={selection}
          onSelect={setSelection}
          onStatus={setStatus}
          onView={onView}
          className="h-full w-full"
        />
        <AnimatePresence>
          {hint || status.truncated || status.failed ? (
            <motion.p
              key={status.failed ? "failed" : status.truncated ? "truncated" : hint}
              role="status"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={spring.ui}
              className={`pointer-events-none absolute bottom-3 left-1/2 z-[500] w-max max-w-[calc(100%-24px)] -translate-x-1/2 rounded-[var(--radius-sm)] px-3 py-1.5 text-caption shadow-[var(--shadow-float)] ${status.failed ? "bg-route text-paper" : "bg-ink text-paper"}`}
            >
              {status.failed ? m.hints.failed : status.truncated ? fill(m.hints.truncated, { n: formatNumber(locale, status.truncated) }) : hint}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <aside className="flex min-w-0 flex-col gap-5 lg:overflow-y-auto lg:pr-1">
        <section aria-labelledby="map-goto" data-tour="map-goto">
          <h2 id="map-goto" className="text-caption font-medium text-ink-3">
            {m.goTo}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {PLACE_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={place === key}
                onClick={() => {
                  setPlace(undefined);
                  // Re-selecting the same place flies back to it.
                  requestAnimationFrame(() => setPlace(key));
                }}
                className={`h-8 rounded-[var(--radius-sm)] border px-2.5 text-left text-body transition-colors ${place === key ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink hover:bg-hover"}`}
              >
                {m.places[key]}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="map-layers">
          <h2 id="map-layers" className="text-caption font-medium text-ink-3">
            {m.layers.title}
          </h2>
          <ul data-tour="map-layers" className="mt-2 divide-y divide-line/70 rounded-[var(--radius-md)] border border-line bg-paper">
            {LAYER_KEYS.map((key) => {
              const waiting = layers[key] && zoom < visibleFrom(key);
              return (
                <li key={key}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-hover">
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      onChange={(e) => setLayers((l) => ({ ...l, [key]: e.target.checked }))}
                      className="size-4 shrink-0 rounded-[var(--radius-xs)] accent-[var(--color-ink)]"
                    />
                    <span className="flex w-4 shrink-0 justify-center">
                      <Swatch layer={key} />
                    </span>
                    <span className={`min-w-0 flex-1 text-body ${waiting ? "text-ink-3" : "text-ink"}`}>{m.layers[key]}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <MapLegend className="mt-3" tour="map-legend" />
        </section>

        <section aria-live="polite" data-tour="map-selected" className="min-h-[148px] rounded-[var(--radius-md)] border border-line bg-paper p-4">
          <AnimatePresence mode="wait" initial={false}>
            {!selection ? (
              <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-body text-ink-3">
                {m.selected.none}
              </motion.p>
            ) : (
              <motion.div key={`${selection.kind}-${selection.id}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.ui}>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate font-mono text-[15px] font-semibold text-ink">{selection.ref}</p>
                  <button type="button" onClick={() => setSelection(null)} aria-label={m.selected.close} className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center rounded-[var(--radius-sm)] text-ink-3 hover:bg-hover hover:text-ink">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {summary?.state === "ready" && summary.data ? (
                  summaryBody(summary.data)
                ) : (
                  <p className="mt-2 text-body text-ink-3">{summary?.state === "failed" ? m.selected.failed : m.selected.loading}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </aside>
    </div>
  );

  function summaryBody(s: Summary) {
    const row = (label: string, value: ReactNode) => (
      <div className="grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] gap-2 py-1.5">
        <dt className="text-ink-3">{label}</dt>
        <dd className="min-w-0 text-ink">{value}</dd>
      </div>
    );
    return (
      <>
        {s.kind === "record" ? <p className="mt-0.5 truncate text-body text-ink-2">{s.label}</p> : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.kind === "record" ? (
            <>
              <StateTag vocab="record" value={s.state} />
              {s.codeState ? <StateTag vocab="code" value={s.codeState} /> : null}
            </>
          ) : (
            <StateTag vocab="intake" value={s.state} />
          )}
        </div>
        <dl className="mt-2 divide-y divide-line/70 text-body">
          {row(m.selected.district, s.district)}
          {s.recordType ? row(m.selected.type, vocab(t, "recordType", s.recordType)) : null}
          {s.source ? row(m.selected.source, vocab(t, "source", s.source)) : null}
          {s.version ? row(m.selected.version, s.version) : null}
          {row(m.selected.updated, <TimeAgo value={s.updatedAt} />)}
        </dl>
        <Link
          href={s.kind === "record" ? `/addresses/${s.ref}` : `/requests/${s.ref}`}
          className="mt-3 inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] bg-ink px-3 text-body font-medium text-paper transition-transform active:scale-[0.97]"
        >
          {s.kind === "record" ? m.selected.openRecord : m.selected.openRequest}
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </>
    );
  }
}
