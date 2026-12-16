"use client";

// One place up close. For a record: the 5 m square its code names, the 500 m area around it with
// its 5 m grid, the building footprint and entrance, and the nearest neighbouring addresses. For a
// request: the reported point, the building and the points field agents captured.

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { GeoJSONOptions, Map as LeafletMap } from "leaflet";
import { areaOutline, decodeLocationCode, spotGridLines, spotOutline } from "@/lib/location-code";
import { INK, REGISTER, REQUEST, YELLOW } from "./palette";

type Leaflet = typeof import("leaflet");

export interface RecordMapProps {
  code: string | null;
  lng: number;
  lat: number;
  footprint: GeoJSON.Geometry | null;
  entrance: [number, number] | null;
  neighbours?: { code: string; label: string; lng: number; lat: number }[];
  /** Points captured on site, drawn as field visits. */
  marks?: { lng: number; lat: number; label: string }[];
  label: string;
  className?: string;
}

// Stable empty lists, so a missing prop does not rebuild the map on every render.
const NO_NEIGHBOURS: NonNullable<RecordMapProps["neighbours"]> = [];
const NO_MARKS: NonNullable<RecordMapProps["marks"]> = [];

export function RecordMap({ code, lng, lat, footprint, entrance, neighbours = NO_NEIGHBOURS, marks = NO_MARKS, label, className = "" }: RecordMapProps) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const router = useRouter();
  const go = useRef(router.push);
  go.current = router.push;

  useEffect(() => {
    let cancelled = false;
    let resize: ResizeObserver | null = null;
    (async () => {
      const mod = await import("leaflet");
      const L = ((mod as unknown as { default?: Leaflet }).default ?? mod) as Leaflet;
      if (cancelled || !node.current || map.current) return;
      const m = L.map(node.current, { zoomControl: true, minZoom: 12, maxZoom: 19, scrollWheelZoom: false, tapHold: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const renderer = L.canvas({ padding: 0.3 });
      const decoded = code ? decodeLocationCode(code) : null;
      if (decoded) {
        L.polygon(areaOutline(decoded), { renderer, color: REGISTER, weight: 1.5, opacity: 0.7, fill: false, dashArray: "6 4", interactive: false }).addTo(m);
        for (const line of spotGridLines(decoded, 1)) L.polyline(line, { renderer, color: INK, weight: 0.5, opacity: 0.14, interactive: false }).addTo(m);
      }
      if (footprint) {
        L.geoJSON(footprint as GeoJSON.GeoJsonObject, { style: { renderer, color: REGISTER, weight: 1.5, fillColor: REGISTER, fillOpacity: 0.16 }, interactive: false } as GeoJSONOptions).addTo(m);
      }
      for (const n of neighbours) {
        L.circleMarker([n.lat, n.lng], { renderer, radius: 5, color: "#ffffff", weight: 1.5, fillColor: REGISTER, fillOpacity: 1 })
          .bindTooltip(`${n.code}`, { direction: "top", offset: [0, -6] })
          .on("click", () => go.current(`/addresses/${n.code}`))
          .addTo(m);
      }
      if (entrance) {
        L.circleMarker([entrance[1], entrance[0]], { renderer, radius: 4, color: "#ffffff", weight: 1.5, fillColor: REQUEST, fillOpacity: 1, interactive: false }).addTo(m);
      }
      for (const mark of marks) {
        L.circleMarker([mark.lat, mark.lng], { renderer, radius: 5, color: INK, weight: 1, fillColor: YELLOW, fillOpacity: 1 })
          .bindTooltip(mark.label, { direction: "top", offset: [0, -6] })
          .addTo(m);
      }
      if (decoded) {
        L.polygon(spotOutline(decoded), { renderer, color: INK, weight: 2, fillColor: YELLOW, fillOpacity: 0.85, interactive: false }).addTo(m);
      }
      L.circleMarker([lat, lng], { renderer, radius: 12, color: INK, weight: 2, fill: false, interactive: false }).addTo(m);
      m.setView([lat, lng], 19);
      resize = new ResizeObserver(() => m.invalidateSize());
      resize.observe(node.current);
      map.current = m;
    })();
    return () => {
      cancelled = true;
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [code, lng, lat, footprint, entrance, neighbours, marks]);

  return <div ref={node} role="region" aria-label={label} className={`registry-map relative isolate overflow-hidden bg-sheet ${className}`} />;
}
