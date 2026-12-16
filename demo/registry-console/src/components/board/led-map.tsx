"use client";

// The country drawn as a board of lights. Every position on the board has a light; land lights
// glow faintly, and lights over mapped buildings glow brighter the larger the share of their
// buildings that has an address. When a code is issued the light under it flashes yellow and the
// light keeps the extra brightness. Bioko and Annobón are set in frames beside Rio Muni, the way
// national maps place them, so the whole country fits one square board.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLive, type LiveEvent } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber } from "@/i18n/config";
import type { LedCell, ProvinceShape } from "@/lib/data/board";

/** One region of the board: a window of the geographic grid placed at an offset on the board. */
interface Frame {
  key: "bioko" | "rioMuni" | "annobon";
  step: number;
  /** Grid columns and rows covered (west to east, south to north), end exclusive. */
  cx0: number;
  cols: number;
  cy0: number;
  rows: number;
  /** Where the frame's north-west light sits on the board. */
  ox: number;
  oy: number;
  inset: boolean;
}

const BOARD = 108;
const FRAMES: Frame[] = [
  { key: "bioko", step: 0.02, cx0: 419, cols: 30, cy0: 159, rows: 32, ox: 0, oy: 0, inset: true },
  { key: "rioMuni", step: 0.02, cx0: 464, cols: 108, cy0: 43, rows: 76, ox: 0, oy: 32, inset: false },
  { key: "annobon", step: 0.004, cx0: 1400, cols: 18, cy0: -370, rows: 23, ox: 86, oy: 3, inset: true },
];

/** Land without mapped buildings. The sea is left as bare ground, so the coast does the dividing. */
const LAND = "#eeeeee";
const FLASH_MS = 2600;

/** Coverage 0..1 to a light colour: the sequential greens, darker where an area is closer to done. */
function lightColour(share: number) {
  const stops = [
    [0, [159, 207, 172]],
    [0.35, [93, 170, 116]],
    [0.7, [31, 122, 62]],
    [1, [15, 74, 36]],
  ] as const;
  let i = 0;
  while (i < stops.length - 2 && share > stops[i + 1][0]) i++;
  const [a, ca] = stops[i];
  const [b, cb] = stops[i + 1];
  const t = Math.min(1, Math.max(0, (share - a) / (b - a)));
  const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

interface Light {
  province: number;
  buildings: number;
  registered: number;
  lng: number;
  lat: number;
}

/** Rasterises the province outlines at one light per pixel; the red channel names the province. */
function landMask(frame: Frame, shapes: ProvinceShape[], include: (shape: ProvinceShape) => boolean): Int16Array {
  const canvas = document.createElement("canvas");
  canvas.width = frame.cols;
  canvas.height = frame.rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const out = new Int16Array(frame.cols * frame.rows).fill(-1);
  if (!ctx) return out;
  const west = frame.cx0 * frame.step;
  const north = (frame.cy0 + frame.rows) * frame.step;
  shapes.forEach((shape, index) => {
    if (!include(shape)) return;
    ctx.fillStyle = `rgb(${(index + 1) * 20},0,0)`;
    ctx.beginPath();
    for (const ring of shape.rings) {
      ring.forEach(([lng, lat], k) => {
        const px = (lng - west) / frame.step;
        const py = (north - lat) / frame.step;
        if (k) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.closePath();
    }
    ctx.fill();
  });
  const data = ctx.getImageData(0, 0, frame.cols, frame.rows).data;
  for (let i = 0; i < out.length; i++) if (data[i * 4 + 3] > 110) out[i] = Math.round(data[i * 4] / 20) - 1;
  return out;
}

function isIssue(e: LiveEvent) {
  return e.subjectKind === "location_record" && e.toState === "active" && e.fromState !== "disputed" && e.fromState !== "active";
}

export function LedMap({ cells, shapes }: { cells: { main: LedCell[]; inset: LedCell[] }; shapes: ProvinceShape[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const live = useLive();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement | null>(null);
  const flashes = useRef<{ x: number; y: number; at: number; issue: boolean }[]>([]);
  const seen = useRef<number | null>(null);
  const frameId = useRef<number | null>(null);
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number; light: Light | null; frame: Frame; land: boolean } | null>(null);
  const [version, setVersion] = useState(0);

  // Board position -> light, built once from the masks and the building counts.
  const board = useRef<{ lights: (Light | null)[]; land: Int16Array } | null>(null);
  const counts = useMemo(() => {
    const key = (step: number, cx: number, cy: number) => `${step}:${cx}:${cy}`;
    const map = new Map<string, [number, number]>();
    for (const [cx, cy, b, r] of cells.main) map.set(key(0.02, cx, cy), [b, r]);
    for (const [cx, cy, b, r] of cells.inset) map.set(key(0.004, cx, cy), [b, r]);
    return { map, key };
  }, [cells]);

  useEffect(() => {
    const lights: (Light | null)[] = Array(BOARD * BOARD).fill(null);
    const land = new Int16Array(BOARD * BOARD).fill(-1);
    for (const frame of FRAMES) {
      const mask = landMask(frame, shapes, (shape) => (frame.key === "annobon") === (shape.code === "AN"));
      const annobon = shapes.findIndex((shape) => shape.code === "AN");
      for (let row = 0; row < frame.rows; row++) {
        for (let col = 0; col < frame.cols; col++) {
          const cx = frame.cx0 + col;
          const cy = frame.cy0 + frame.rows - 1 - row;
          const at = (frame.oy + row) * BOARD + frame.ox + col;
          const province = mask[row * frame.cols + col];
          const found = counts.map.get(counts.key(frame.step, cx, cy));
          if (province >= 0) land[at] = province;
          if (found) {
            const pIndex = province >= 0 ? province : frame.key === "annobon" ? annobon : -1;
            lights[at] = { province: pIndex, buildings: found[0], registered: found[1], lng: (cx + 0.5) * frame.step, lat: (cy + 0.5) * frame.step };
            if (land[at] < 0) land[at] = pIndex;
          }
        }
      }
    }
    board.current = { lights, land };
    setVersion((v) => v + 1);
  }, [counts, shapes]);

  useEffect(() => {
    const node = wrap.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setSize(Math.floor(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const pitch = size / BOARD;

  // The resting board, drawn once per size or data change into an offscreen canvas.
  const drawBase = useCallback(() => {
    if (!board.current || !size) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const off = base.current ?? document.createElement("canvas");
    off.width = Math.round(size * dpr);
    off.height = Math.round(size * dpr);
    const ctx = off.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const { lights, land } = board.current;
    for (let i = 0; i < BOARD * BOARD; i++) {
      const x = (i % BOARD) + 0.5;
      const y = Math.floor(i / BOARD) + 0.5;
      const light = lights[i];
      let r = pitch * 0.26;
      if (light) {
        ctx.fillStyle = lightColour(light.buildings ? light.registered / light.buildings : 0);
        r = pitch * (light.buildings >= 400 ? 0.48 : light.buildings >= 40 ? 0.42 : 0.36);
      } else if (land[i] >= 0) ctx.fillStyle = LAND;
      else continue;
      ctx.beginPath();
      ctx.arc(x * pitch, y * pitch, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Frames around the moved islands, as atlases draw them.
    ctx.strokeStyle = "#d0d0d0";
    ctx.lineWidth = 1;
    for (const f of FRAMES.filter((f) => f.inset)) ctx.strokeRect(f.ox * pitch + 0.5, f.oy * pitch + 0.5, f.cols * pitch - 1, f.rows * pitch - 1);
    base.current = off;
  }, [size, pitch]);

  const paint = useCallback(() => {
    const el = canvas.current;
    if (!el || !base.current || !size) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (el.width !== Math.round(size * dpr)) {
      el.width = Math.round(size * dpr);
      el.height = Math.round(size * dpr);
    }
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(base.current, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now();
    flashes.current = flashes.current.filter((f) => now - f.at < FLASH_MS);
    for (const f of flashes.current) {
      const k = (now - f.at) / FLASH_MS;
      // Batched events start a little apart; one that has not started yet waits its turn.
      if (k < 0) continue;
      const cx = (f.x + 0.5) * pitch;
      const cy = (f.y + 0.5) * pitch;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = f.issue ? "#facc15" : "#0d0d0d";
      ctx.beginPath();
      ctx.arc(cx, cy, pitch * (f.issue ? 0.6 : 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = f.issue ? "#0d0d0d" : "#585858";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, pitch * (0.8 + k * 3.2), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (hover) {
      ctx.strokeStyle = "#0d0d0d";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hover.x * pitch + 0.75, hover.y * pitch + 0.75, pitch - 1.5, pitch - 1.5);
    }
    frameId.current = flashes.current.length ? requestAnimationFrame(paint) : null;
  }, [size, pitch, hover]);

  // The base only redraws when the size or the data changes; hovering repaints from it.
  useEffect(() => {
    drawBase();
  }, [drawBase, version]);
  useEffect(() => {
    paint();
  }, [paint, version]);

  // New events: flash the light under them; an issued code also brightens that light for good.
  useEffect(() => {
    const newest = live.events[0]?.id ?? 0;
    if (seen.current === null) {
      seen.current = newest;
      return;
    }
    const fresh = live.events.filter((e) => e.id > (seen.current ?? 0) && e.lng !== null && e.lat !== null);
    seen.current = Math.max(seen.current, newest);
    if (!fresh.length || !board.current) return;
    let touched = false;
    fresh.forEach((e, n) => {
      for (const frame of FRAMES) {
        const col = Math.floor((e.lng as number) / frame.step) - frame.cx0;
        const rowFromSouth = Math.floor((e.lat as number) / frame.step) - frame.cy0;
        if (col < 0 || col >= frame.cols || rowFromSouth < 0 || rowFromSouth >= frame.rows) continue;
        const x = frame.ox + col;
        const y = frame.oy + frame.rows - 1 - rowFromSouth;
        const issue = isIssue(e);
        // Spread a batch over a few seconds so it reads as activity, not a single blink.
        flashes.current.push({ x, y, at: performance.now() + n * 260, issue });
        const light = board.current?.lights[y * BOARD + x];
        if (issue && light && light.registered < light.buildings) {
          light.registered += 1;
          touched = true;
        }
        break;
      }
    });
    if (touched) drawBase();
    if (frameId.current === null) frameId.current = requestAnimationFrame(paint);
  }, [live.events, drawBase, paint]);

  useEffect(() => () => {
    if (frameId.current !== null) cancelAnimationFrame(frameId.current);
  }, []);

  const totals = useMemo(() => {
    const all = cells.main.length + cells.inset.length;
    const lit = cells.main.filter((c) => c[3] > 0).length + cells.inset.filter((c) => c[3] > 0).length;
    return { all, lit };
  }, [cells]);

  const locate = (clientX: number, clientY: number, el: HTMLElement) => {
    if (!board.current || !pitch) return null;
    const box = el.getBoundingClientRect();
    const x = Math.floor((clientX - box.left) / pitch);
    const y = Math.floor((clientY - box.top) / pitch);
    if (x < 0 || y < 0 || x >= BOARD || y >= BOARD) return null;
    const frame = FRAMES.find((f) => x >= f.ox && x < f.ox + f.cols && y >= f.oy && y < f.oy + f.rows);
    if (!frame) return null;
    const i = y * BOARD + x;
    return { x, y, frame, light: board.current.lights[i], land: board.current.land[i] >= 0 };
  };

  const hoverProvince = hover ? shapes[hover.light?.province ?? board.current?.land[hover.y * BOARD + hover.x] ?? -1] : undefined;
  const labelAt = (f: Frame, dx: number, dy: number) => ({ left: (f.ox + dx) * pitch, top: (f.oy + dy) * pitch });

  return (
    <section data-tour="lights" aria-labelledby="led-title" className="min-w-0 rounded-[var(--radius-md)] border border-line bg-paper p-5 sm:p-6">
      <h2 id="led-title" className="panel-title">
        {t.board.map.title}
      </h2>
      <p className="panel-note">{t.board.map.note}</p>
      <div ref={wrap} className="relative mx-auto mt-4 w-full max-w-[560px]" style={{ height: size || undefined, aspectRatio: size ? undefined : "1 / 1" }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={fill(t.board.map.label, { lit: formatNumber(locale, totals.lit), n: formatNumber(locale, totals.all) })}
          className="absolute inset-0 size-full cursor-crosshair"
          style={{ width: size, height: size }}
          onPointerMove={(e) => setHover(locate(e.clientX, e.clientY, e.currentTarget))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const at = locate(e.clientX, e.clientY, e.currentTarget);
            if (!at) return;
            const lng = (at.frame.cx0 + (at.x - at.frame.ox) + 0.5) * at.frame.step;
            const lat = (at.frame.cy0 + at.frame.rows - 1 - (at.y - at.frame.oy) + 0.5) * at.frame.step;
            router.push(`/map?at=${lat.toFixed(4)},${lng.toFixed(4)},${at.frame.step < 0.01 ? 15 : 13}`);
          }}
        />
        {size ? (
          <>
            <span className="pointer-events-none absolute text-caption font-semibold text-ink-2" style={labelAt(FRAMES[0], 1, FRAMES[0].rows + 0.6)}>
              {t.board.map.bioko}
            </span>
            <span className="pointer-events-none absolute text-caption font-semibold text-ink-2" style={labelAt(FRAMES[1], 60, 1.2)}>
              {t.board.map.rioMuni}
            </span>
            <span className="pointer-events-none absolute text-caption font-semibold text-ink-2" style={labelAt(FRAMES[2], -0.2, FRAMES[2].rows + 0.6)}>
              {t.board.map.annobon}
            </span>
          </>
        ) : null}
        {hover ? (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-[240px] rounded-[var(--radius-sm)] bg-sheet px-2.5 py-2 text-caption text-ink ring-1 ring-line"
            style={{
              left: Math.min(Math.max(0, hover.x * pitch + pitch * 1.6), Math.max(0, size - 240)),
              top: Math.max(0, hover.y * pitch - 52),
            }}
          >
            <p className="font-semibold">{hoverProvince?.name ?? t.board.map[hover.frame.key]}</p>
            <p className="tabular-nums text-ink-2">
              {hover.light ? fill(t.board.map.cell, { r: formatNumber(locale, hover.light.registered), b: formatNumber(locale, hover.light.buildings) }) : t.board.map.empty}
            </p>
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-caption text-ink-2">
        <div className="flex items-center gap-2 whitespace-nowrap" aria-hidden="true">
          <span>{t.board.map.legendLow}</span>
          {[0, 0.25, 0.5, 0.75, 1].map((s) => (
            <span key={s} className="size-2.5 rounded-full" style={{ background: lightColour(s) }} />
          ))}
          <span>{t.board.map.legendHigh}</span>
        </div>
        <div className="flex items-center gap-2 whitespace-nowrap" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-signal ring-1 ring-ink" />
          <span>{t.board.map.legendNow}</span>
        </div>
      </div>
    </section>
  );
}
