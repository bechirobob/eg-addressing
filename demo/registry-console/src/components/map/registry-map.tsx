"use client";

// The register on the national grid. Leaflet loads in the browser only and draws every vector
// layer on canvas, so a few thousand area squares and points stay smooth while panning.
// Far out, each 500 m area with addresses is a dot; closer, a square shaded by how many it
// holds; closer still the squares open up to show single addresses, open requests, today's
// visits, building outlines and finally the 5 m squares a code names. Live events from the
// shared poller ripple where they happen.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, PathOptions, Renderer } from "leaflet";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber } from "@/i18n/config";
import { eventColour } from "@/lib/events";
import { areaGridLines, areaOutline, decodeLocationCode, encodeLocationCode, spotGridLines, spotOutline } from "@/lib/location-code";
import { INK, RAMP, REGISTER, REQUEST, VISIT, YELLOW } from "./palette";
import type { PlaceKey } from "./places";
import { withBase } from "@/lib/base-path";

export type { PlaceKey } from "./places";

type Leaflet = typeof import("leaflet");


const COUNTRY: [[number, number], [number, number]] = [
  [0.9, 8.4],
  [3.85, 11.4],
];
const PLACES: Record<Exclude<PlaceKey, "country">, { center: [number, number]; zoom: number }> = {
  malabo: { center: [3.748, 8.782], zoom: 13 },
  bata: { center: [1.857, 9.787], zoom: 13 },
  ebebiyin: { center: [2.152, 11.334], zoom: 14 },
  mongomo: { center: [1.629, 11.316], zoom: 14 },
};

export interface Layers {
  areas: boolean;
  addresses: boolean;
  requests: boolean;
  visits: boolean;
  buildings: boolean;
  grid: boolean;
  pulses: boolean;
}
export const ALL_LAYERS: Layers = { areas: true, addresses: true, requests: true, visits: true, buildings: true, grid: true, pulses: true };

export interface Selection {
  kind: "record" | "request";
  id: number;
  ref: string;
  lat: number;
  lng: number;
}

export interface MapStatus {
  zoom: number;
  loading: boolean;
  failed: boolean;
  truncated: number | null;
}

export interface MapView {
  lat: number;
  lng: number;
  zoom: number;
}

/** [lng, lat, kind, state, id, label]: kind 0 address, 1 open request, 2 visit today. */
type Point = [number, number, 0 | 1 | 2, string, number, string];

export const ZOOM = { squares: 12, points: 14, outlines: 15, buildings: 17, spots: 18 } as const;

const POLL_WINDOW_MS = 3600;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Keeps a request box inside what the API accepts, centred on the view. */
function clampBox(map: LeafletMap, span: number): string {
  const b = map.getBounds();
  const c = map.getCenter();
  const half = span / 2;
  const west = Math.max(b.getWest(), c.lng - half);
  const east = Math.min(b.getEast(), c.lng + half);
  const south = Math.max(b.getSouth(), c.lat - half);
  const north = Math.min(b.getNorth(), c.lat + half);
  return [west, south, east, north].map((n) => n.toFixed(5)).join(",");
}

export function RegistryMap({
  areas,
  label,
  place,
  initialView,
  explore = false,
  layers = ALL_LAYERS,
  selection = null,
  onSelect,
  onStatus,
  onView,
  className = "",
}: {
  areas: [string, number][];
  label: string;
  place?: PlaceKey;
  initialView?: MapView | null;
  explore?: boolean;
  layers?: Layers;
  selection?: Selection | null;
  onSelect?: (selection: Selection | null) => void;
  onStatus?: (status: MapStatus) => void;
  onView?: (view: MapView) => void;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const live = useLive();
  const node = useRef<HTMLDivElement>(null);
  const lib = useRef<Leaflet | null>(null);
  const map = useRef<LeafletMap | null>(null);
  const groups = useRef<Record<"areas" | "buildings" | "grid" | "points" | "selection" | "pulses", LayerGroup> | null>(null);
  const renderers = useRef<Record<"areas" | "buildings" | "grid" | "points" | "selection", Renderer> | null>(null);
  const callbacks = useRef({ onSelect, onStatus, onView, explore, router });
  callbacks.current = { onSelect, onStatus, onView, explore, router };
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<{ zoom: number; lat: number; lng: number; moved: number }>({ zoom: 0, lat: 0, lng: 0, moved: 0 });
  const [points, setPoints] = useState<Point[]>([]);
  const [buildings, setBuildings] = useState<{ id: number; registered: boolean; geometry: GeoJSON.Geometry }[]>([]);
  const status = useRef<MapStatus>({ zoom: 0, loading: false, failed: false, truncated: null });
  const pulsed = useRef(0);

  const report = (patch: Partial<MapStatus>) => {
    status.current = { ...status.current, ...patch };
    callbacks.current.onStatus?.(status.current);
  };

  // Each area once: its square, its centre and its shade.
  const cells = useMemo(() => {
    const sorted = areas.map(([, n]) => n).sort((a, b) => a - b);
    const cut = [0.35, 0.6, 0.8, 0.93].map((q) => sorted[Math.floor(q * (sorted.length - 1))] ?? 0);
    return areas.flatMap(([area, n]) => {
      const decoded = decodeLocationCode(`${area}-0000`);
      if (!decoded) return [];
      const outline = areaOutline(decoded);
      const lat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
      const lng = outline.reduce((s, p) => s + p[1], 0) / outline.length;
      const shade = cut.filter((c) => n > c).length;
      return [{ area, n, outline, lat, lng, shade }];
    });
  }, [areas]);

  useEffect(() => {
    let cancelled = false;
    let resize: ResizeObserver | null = null;
    (async () => {
      const mod = await import("leaflet");
      const L = ((mod as unknown as { default?: Leaflet }).default ?? mod) as Leaflet;
      if (cancelled || !node.current || map.current) return;
      lib.current = L;
      const m = L.map(node.current, {
        zoomControl: true,
        attributionControl: true,
        minZoom: 7,
        maxZoom: 19,
        scrollWheelZoom: callbacks.current.explore,
        zoomSnap: 0.5,
        tapHold: false,
      });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const panes: [string, number][] = [
        ["buildings", 405],
        ["areas", 410],
        ["grid", 415],
        ["points", 420],
        ["selection", 430],
        ["pulses", 640],
      ];
      for (const [name, z] of panes) {
        const pane = m.createPane(name);
        pane.style.zIndex = String(z);
        if (name === "pulses" || name === "grid") pane.style.pointerEvents = "none";
      }
      renderers.current = {
        buildings: L.canvas({ pane: "buildings", padding: 0.2 }),
        areas: L.canvas({ pane: "areas", padding: 0.2 }),
        grid: L.canvas({ pane: "grid", padding: 0.2 }),
        points: L.canvas({ pane: "points", padding: 0.2, tolerance: 4 }),
        selection: L.canvas({ pane: "selection", padding: 0.2 }),
      };
      groups.current = {
        buildings: L.layerGroup().addTo(m),
        areas: L.layerGroup().addTo(m),
        grid: L.layerGroup().addTo(m),
        points: L.layerGroup().addTo(m),
        selection: L.layerGroup().addTo(m),
        pulses: L.layerGroup().addTo(m),
      };
      if (initialView) m.setView([initialView.lat, initialView.lng], initialView.zoom);
      else if (place && place !== "country") m.setView(PLACES[place].center, PLACES[place].zoom);
      else m.fitBounds(COUNTRY);
      const moved = () => {
        const c = m.getCenter();
        const zoom = m.getZoom();
        setView((v) => ({ zoom, lat: c.lat, lng: c.lng, moved: v.moved + 1 }));
        report({ zoom });
        callbacks.current.onView?.({ lat: c.lat, lng: c.lng, zoom });
      };
      m.on("moveend", moved);
      m.on("click", () => callbacks.current.onSelect?.(null));
      resize = new ResizeObserver(() => m.invalidateSize());
      resize.observe(node.current);
      map.current = m;
      moved();
      setReady(true);
    })();
    return () => {
      cancelled = true;
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
      groups.current = null;
    };
    // The map is created once; place changes fly the existing map below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Changing place flies there; the first render already started there.
  const lastPlace = useRef(place);
  useEffect(() => {
    const m = map.current;
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    if (!m || !place) return;
    if (place === "country") m.flyToBounds(COUNTRY, { duration: 1.1 });
    else m.flyTo(PLACES[place].center, PLACES[place].zoom, { duration: 1.1 });
  }, [place]);

  // Area dots and squares. They redraw only when the zoom crosses a threshold.
  const areaMode = view.zoom < ZOOM.squares ? "dot" : view.zoom < ZOOM.outlines ? "fill" : "line";
  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.areas;
    const renderer = renderers.current?.areas;
    if (!L || !group || !renderer) return;
    group.clearLayers();
    if (!layers.areas) return;
    for (const cell of cells) {
      const colour = RAMP[cell.shade];
      const layer =
        areaMode === "dot"
          ? L.circleMarker([cell.lat, cell.lng], { renderer, radius: 2 + cell.shade * 0.7, stroke: false, fillColor: colour, fillOpacity: 0.9 })
          : L.polygon(cell.outline, {
              renderer,
              color: areaMode === "line" ? REGISTER : "#ffffff",
              weight: areaMode === "line" ? 1 : 0.6,
              opacity: areaMode === "line" ? 0.5 : 0.9,
              fillColor: colour,
              fillOpacity: areaMode === "line" ? 0.06 : 0.62,
            });
      layer.bindTooltip(
        `<strong>${escape(fill(t.map.area, { code: cell.area }))}</strong><br>${escape(fill(t.map.areaCount, { n: formatNumber(locale, cell.n) }))}`,
        { sticky: true, direction: "top", offset: [0, -6] },
      );
      layer.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        const m = map.current;
        if (!m) return;
        if (callbacks.current.explore) {
          if (m.getZoom() < ZOOM.outlines) m.flyTo([cell.lat, cell.lng], ZOOM.outlines + 1, { duration: 0.8 });
        } else {
          callbacks.current.router.push(`/map?at=${cell.lat.toFixed(5)},${cell.lng.toFixed(5)},${ZOOM.outlines + 1}`);
        }
      });
      layer.addTo(group);
    }
  }, [cells, areaMode, layers.areas, ready, t, locale]);

  // Single addresses, open requests and today's visits, fetched for the view once it is close enough.
  useEffect(() => {
    const m = map.current;
    if (!explore || !m || view.zoom < ZOOM.points) {
      setPoints([]);
      report({ truncated: null, loading: false, failed: false });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      report({ loading: true });
      try {
        const res = await fetch(withBase(`/api/map/points?bbox=${clampBox(m, 0.11)}`), { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { points: Point[]; truncated: boolean };
        setPoints(body.points);
        report({ loading: false, failed: false, truncated: body.truncated ? body.points.filter((p) => p[2] === 0).length : null });
      } catch (error) {
        if ((error as Error).name !== "AbortError") report({ loading: false, failed: true });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // view.moved changes on every pan and zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explore, view.moved, ready]);

  // Points refresh every half minute so new addresses appear without moving the map.
  useEffect(() => {
    if (!explore) return;
    const id = window.setInterval(() => {
      if (!document.hidden && map.current && map.current.getZoom() >= ZOOM.points) setView((v) => ({ ...v, moved: v.moved + 1 }));
    }, 30_000);
    return () => window.clearInterval(id);
  }, [explore]);

  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.points;
    const renderer = renderers.current?.points;
    if (!L || !group || !renderer) return;
    group.clearLayers();
    const radius = view.zoom >= ZOOM.spots ? 6 : view.zoom >= ZOOM.buildings ? 5 : view.zoom >= ZOOM.outlines ? 4 : 3;
    for (const [lng, lat, kind, state, id, ref] of points) {
      if ((kind === 0 && !layers.addresses) || (kind === 1 && !layers.requests) || (kind === 2 && !layers.visits)) continue;
      const reserved = kind === 0 && state === "reserved-internal";
      const marker = L.circleMarker([lat, lng], {
        renderer,
        radius: kind === 0 ? radius : radius + 0.5,
        color: reserved ? REGISTER : "#ffffff",
        weight: reserved ? 2 : 1,
        fillColor: kind === 0 ? (reserved ? "#ffffff" : REGISTER) : kind === 1 ? REQUEST : VISIT,
        fillOpacity: 1,
      });
      marker.bindTooltip(escape(ref), { direction: "top", offset: [0, -radius - 2] });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        callbacks.current.onSelect?.({ kind: kind === 0 ? "record" : "request", id, ref, lat, lng });
      });
      marker.addTo(group);
    }
  }, [points, layers.addresses, layers.requests, layers.visits, view.zoom, ready]);

  // Building outlines, register blue where the building has an address.
  useEffect(() => {
    const m = map.current;
    if (!explore || !m || !layers.buildings || view.zoom < ZOOM.buildings) {
      setBuildings([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(withBase(`/api/map/buildings?bbox=${clampBox(m, 0.019)}`), { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        setBuildings(((await res.json()) as { buildings: typeof buildings }).buildings);
      } catch (error) {
        if ((error as Error).name !== "AbortError") report({ failed: true });
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explore, view.moved, layers.buildings, ready]);

  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.buildings;
    const renderer = renderers.current?.buildings;
    if (!L || !group || !renderer) return;
    group.clearLayers();
    for (const b of buildings) {
      L.geoJSON(b.geometry as GeoJSON.GeoJsonObject, {
        interactive: false,
        style: {
          renderer,
          color: b.registered ? REGISTER : INK,
          weight: 1,
          opacity: b.registered ? 0.9 : 0.35,
          fillColor: b.registered ? REGISTER : INK,
          fillOpacity: b.registered ? 0.22 : 0.04,
        } as PathOptions,
      }).addTo(group);
    }
  }, [buildings, ready]);

  // The code grid: 500 m area lines around the centre, then the 5 m squares of the centre's area.
  const centreCode = view.zoom >= ZOOM.outlines ? encodeLocationCode(view.lat, view.lng) : null;
  const centreArea = centreCode?.slice(0, 7) ?? null;
  const gridDetail = view.zoom >= ZOOM.spots ? 1 : view.zoom >= ZOOM.buildings ? 10 : 0;
  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.grid;
    const renderer = renderers.current?.grid;
    if (!L || !group || !renderer) return;
    group.clearLayers();
    if (!explore || !layers.grid || !centreArea) return;
    const decoded = decodeLocationCode(`${centreArea}-0000`);
    if (!decoded) return;
    for (const line of areaGridLines(decoded, 3)) L.polyline(line, { renderer, color: INK, weight: 1, opacity: 0.32, interactive: false }).addTo(group);
    if (gridDetail) {
      for (const line of spotGridLines(decoded, gridDetail)) L.polyline(line, { renderer, color: INK, weight: 0.6, opacity: gridDetail === 1 ? 0.16 : 0.22, interactive: false }).addTo(group);
    }
  }, [explore, layers.grid, centreArea, gridDetail, ready]);

  // The selected point: a ring, and for an address the 5 m square its code names.
  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.selection;
    const renderer = renderers.current?.selection;
    if (!L || !group || !renderer) return;
    group.clearLayers();
    if (!selection) return;
    if (selection.kind === "record") {
      const decoded = decodeLocationCode(selection.ref);
      if (decoded) L.polygon(spotOutline(decoded), { renderer, color: INK, weight: 2, fillColor: YELLOW, fillOpacity: 0.7, interactive: false }).addTo(group);
    }
    L.circleMarker([selection.lat, selection.lng], { renderer, radius: 11, color: INK, weight: 2, fill: false, interactive: false }).addTo(group);
  }, [selection, ready]);

  // Live ripples. Each poll brings a batch; spreading it over the poll window keeps the map breathing
  // instead of flashing every four seconds. Events older than the window, such as the backlog the
  // first poll returns, do not ripple.
  useEffect(() => {
    const L = lib.current;
    const group = groups.current?.pulses;
    if (!L || !group) return;
    const now = live.serverNow ? Date.parse(live.serverNow) : Date.now();
    const fresh = live.events.filter((e) => e.id > pulsed.current && e.lat !== null && e.lng !== null && now - Date.parse(e.at) < 20_000);
    if (live.events.length) pulsed.current = Math.max(pulsed.current, ...live.events.map((e) => e.id));
    if (!layers.pulses || !fresh.length) return;
    const batch = fresh.slice(0, 30).reverse();
    const timers = batch.map((e, i) =>
      window.setTimeout(() => {
        const marker = L.marker([e.lat!, e.lng!], {
          icon: L.divIcon({ className: "map-pulse-icon", html: '<span class="map-pulse"></span><span class="map-pulse-core"></span>', iconSize: [18, 18] }),
          interactive: false,
          keyboard: false,
          pane: "pulses",
        }).addTo(group);
        const el = marker.getElement();
        if (el) el.style.color = eventColour(e);
        window.setTimeout(() => marker.remove(), 1900);
      }, (i * POLL_WINDOW_MS) / batch.length),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [live.events, live.serverNow, layers.pulses, ready]);

  return <div ref={node} role="region" aria-label={label} className={`registry-map relative isolate overflow-hidden bg-sheet ${className}`} />;
}
