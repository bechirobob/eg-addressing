import type { LayerGroup, Map as LeafletMap, Tooltip } from 'leaflet';

import {
  REGION_NAMES,
  areaGridLines,
  areaOutline,
  regionOutline,
  spotBand,
  spotGridLines,
  spotOutline,
  type DecodedLocationCode,
  type LatLng,
  type Region,
} from '../lib/location-code';

export type LeafletModule = typeof import('leaflet');

// The code's part colours, as in globals.css: region green, area slate, spot water blue.
export const MAP_COLOURS = { region: '#1f7a3e', area: '#557391', spot: '#0073ce' } as const;

/** Malabo, around the homepage's example code BI-CNZA-6847. */
export const MALABO: LatLng = [3.7531, 8.7813];

export function createBaseMap(L: LeafletModule, element: HTMLElement, options: { interactive: boolean }): LeafletMap {
  const map = L.map(element, {
    zoomControl: false,
    attributionControl: true,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    // Zoom 5 still fits all three grids on a phone-sized map and goes no wider than the Gulf of Guinea.
    minZoom: 5,
    maxZoom: 21,
    // A page scroll must never turn into a map zoom; the buttons and pinch still zoom.
    scrollWheelZoom: false,
    dragging: options.interactive,
    touchZoom: options.interactive,
    doubleClickZoom: options.interactive,
    boxZoom: false,
    keyboard: options.interactive,
  }).setView(MALABO, 13);
  if (options.interactive) L.control.zoom({ position: 'bottomright' }).addTo(map);
  // OpenStreetMap draws to zoom 19; past that Leaflet enlarges the last tiles so a 5 m square
  // still fills a good part of the screen.
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 19,
    maxZoom: 21,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  return map;
}

type NoteDirection = 'top' | 'right' | 'left' | 'bottom';
type NoteKind = 'region' | 'area' | 'spot' | 'band';

/** One place a note may sit: the point it points at and the side of that point it sits on. */
interface NoteSpot {
  at: LatLng;
  direction: NoteDirection;
}

interface DrawnNote {
  tooltip: Tooltip;
  kind: NoteKind;
  spots: NoteSpot[];
}

const NOTE_OFFSETS: Record<NoteDirection, [number, number]> = { right: [10, 0], left: [-10, 0], bottom: [0, 14], top: [0, -14] };

/** The square's note is placed first, then the bands', then the area's and the region's. */
const NOTE_PRIORITY: Record<NoteKind, number> = { spot: 0, band: 1, area: 2, region: 3 };

/** Space kept between a note and the map's edge. */
const NOTE_MARGIN = 4;

function note(L: LeafletModule, at: LatLng, html: string, kind: NoteKind, direction: NoteDirection) {
  return L.tooltip({ permanent: true, direction, className: `map-note map-note-${kind}`, offset: NOTE_OFFSETS[direction], opacity: 1 })
    .setLatLng(at)
    .setContent(html);
}

function between(from: LatLng, to: LatLng, share = 0.5): LatLng {
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function boundsOf(corners: LatLng[]): [LatLng, LatLng] {
  const lats = corners.map((corner) => corner[0]);
  const lngs = corners.map((corner) => corner[1]);
  return [
    [Math.min(...lats), Math.min(...lngs)],
    [Math.max(...lats), Math.max(...lngs)],
  ];
}

/**
 * Draws one code on a map, part by part, each with its annotation: the region's grid, the 500 m
 * area and its 5 m grid lines, the row and column the spot digits count, and the 5 m square.
 */
export class CodeDrawing {
  private readonly group: LayerGroup;
  private notes: DrawnNote[] = [];
  private square: LatLng[] | null = null;

  constructor(
    private readonly L: LeafletModule,
    private readonly map: LeafletMap,
  ) {
    this.group = L.layerGroup().addTo(map);
  }

  clear() {
    this.group.clearLayers();
    this.notes = [];
    this.square = null;
  }

  /** Adds a note at the first of its spots; arrangeNotes may move it to a later one. */
  private addNote(kind: NoteKind, html: string, spots: NoteSpot[]) {
    const tooltip = note(this.L, spots[0].at, html, kind, spots[0].direction).addTo(this.group);
    this.notes.push({ tooltip, kind, spots });
  }

  region(region: Region, label = true) {
    const corners = regionOutline(region);
    this.L.polygon(corners, { color: MAP_COLOURS.region, weight: 2, dashArray: '6 6', fillColor: MAP_COLOURS.region, fillOpacity: 0.05, interactive: false }).addTo(this.group);
    if (!label) return;
    const [southWest, southEast, northEast, northWest] = corners;
    this.addNote('region', `<b>${region}</b> ${REGION_NAMES[region]} grid`, [
      { at: northWest, direction: 'right' },
      { at: between(southEast, northEast), direction: 'right' },
      { at: between(southWest, northWest), direction: 'left' },
      { at: southWest, direction: 'right' },
      { at: northEast, direction: 'left' },
      { at: southEast, direction: 'left' },
    ]);
  }

  area(decoded: DecodedLocationCode, label = true) {
    const corners = areaOutline(decoded);
    this.L.polygon(corners, { color: MAP_COLOURS.area, weight: 2.5, fillColor: MAP_COLOURS.area, fillOpacity: 0.06, interactive: false }).addTo(this.group);
    if (!label) return;
    const [southWest, southEast, northEast, northWest] = corners;
    this.addNote('area', `<b>${decoded.area}</b> 500 m area`, [
      { at: northWest, direction: 'right' },
      { at: southWest, direction: 'right' },
      { at: northEast, direction: 'left' },
      { at: southEast, direction: 'left' },
      { at: between(southWest, northWest, 0.75), direction: 'right' },
      { at: between(southWest, northWest, 0.25), direction: 'right' },
      { at: between(southEast, northEast, 0.75), direction: 'left' },
      { at: between(southEast, northEast, 0.25), direction: 'left' },
    ]);
  }

  /** The 5 m grid inside the area, every `step` squares. */
  grid(decoded: DecodedLocationCode, step: number) {
    for (const line of spotGridLines(decoded, step)) {
      this.L.polyline(line, { color: MAP_COLOURS.area, weight: 1, opacity: step === 1 ? 0.3 : 0.45, interactive: false }).addTo(this.group);
    }
  }

  /** The 500 m areas around the code's own, `reach` areas out on every side. */
  areas(decoded: DecodedLocationCode, reach: number) {
    for (const line of areaGridLines(decoded, reach)) {
      this.L.polyline(line, { color: MAP_COLOURS.area, weight: 1.5, opacity: 0.55, interactive: false }).addTo(this.group);
    }
  }

  band(decoded: DecodedLocationCode, which: 'row' | 'column', label = true) {
    const corners = spotBand(decoded, which);
    // A thin edge keeps the band visible when it is only a few pixels wide.
    this.L.polygon(corners, { color: MAP_COLOURS.spot, weight: 1, opacity: 0.85, fillColor: MAP_COLOURS.spot, fillOpacity: 0.22, interactive: false }).addTo(this.group);
    if (!label) return;
    const [southWest, southEast, northEast, northWest] = corners;
    // Each note stays on its own band, inside the area. Spots are tried from the end of the band
    // furthest from the square, because the square's note shares the band.
    const squareInEast = decoded.column >= 50;
    if (which === 'column') {
      const south = between(southWest, southEast);
      const north = between(northWest, northEast);
      const sides: NoteDirection[] = squareInEast ? ['left', 'right'] : ['right', 'left'];
      const spots: NoteSpot[] = [{ at: north, direction: 'bottom' }, { at: south, direction: 'top' }];
      for (const share of [0.92, 0.08, 0.7, 0.3]) {
        for (const direction of sides) spots.push({ at: between(south, north, share), direction });
      }
      this.addNote('band', `Column <b>${decoded.spot.slice(2)}</b> from the west`, spots);
      return;
    }
    const west = between(southWest, northWest);
    const east = between(southEast, northEast);
    const shares = squareInEast ? [0.22, 0.1, 0.5, 0.78] : [0.78, 0.9, 0.5, 0.22];
    const spots: NoteSpot[] = [];
    for (const share of shares) {
      for (const direction of ['top', 'bottom'] as NoteDirection[]) spots.push({ at: between(west, east, share), direction });
    }
    this.addNote('band', `Row <b>${decoded.spot.slice(0, 2)}</b> from the south`, spots);
  }

  spot(decoded: DecodedLocationCode, label = true) {
    const corners = spotOutline(decoded);
    this.square = corners;
    this.L.polygon(corners, { color: MAP_COLOURS.spot, weight: 3, fillColor: MAP_COLOURS.spot, fillOpacity: 0.32, interactive: false }).addTo(this.group);
    if (!label) return;
    const [southWest, southEast, northEast, northWest] = corners;
    const east: NoteSpot = { at: between(southEast, northEast), direction: 'right' };
    const west: NoteSpot = { at: between(southWest, northWest), direction: 'left' };
    // A square in the east of its area labels to the west first, where the area has room.
    const sides = decoded.column >= 60 ? [west, east] : [east, west];
    this.addNote('spot', `<b>${decoded.spot}</b> this 5 m square`, [
      ...sides,
      { at: between(northWest, northEast), direction: 'top' },
      { at: between(southWest, southEast), direction: 'bottom' },
    ]);
  }

  /**
   * Moves each note to its first spot that stays inside the map and clear of the square, the map's
   * controls, any `obstacles` laid over the map, and the notes placed before it. The square's and
   * the bands' notes keep their first spot when none is clear; the area's and the region's hide,
   * since the code beside the map still names them. Call it once the view has settled: during a
   * flight Leaflet scales the panes, and the measured boxes would be wrong.
   */
  arrangeNotes(obstacles: Element[] = []) {
    const container = this.map.getContainer();
    const frame = container.getBoundingClientRect();
    const taken = [...container.querySelectorAll('.leaflet-control'), ...obstacles].map((element) => element.getBoundingClientRect());
    if (this.square) {
      const points = this.square.map((corner) => this.map.latLngToContainerPoint(corner));
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      const left = frame.left + Math.min(...xs) - 2;
      const top = frame.top + Math.min(...ys) - 2;
      taken.push(new DOMRect(left, top, Math.max(...xs) - Math.min(...xs) + 4, Math.max(...ys) - Math.min(...ys) + 4));
    }
    const inside = (box: DOMRect) =>
      box.left >= frame.left + NOTE_MARGIN && box.right <= frame.right - NOTE_MARGIN && box.top >= frame.top + NOTE_MARGIN && box.bottom <= frame.bottom - NOTE_MARGIN;
    const ordered = [...this.notes].sort((a, b) => NOTE_PRIORITY[a.kind] - NOTE_PRIORITY[b.kind]);
    for (const drawn of ordered) {
      const element = drawn.tooltip.getElement();
      if (!element) continue;
      element.classList.remove('is-crowded');
      const clear = drawn.spots.find((spot) => {
        this.moveNote(drawn.tooltip, spot);
        const box = element.getBoundingClientRect();
        return inside(box) && !taken.some((other) => overlaps(box, other));
      });
      if (!clear) {
        this.moveNote(drawn.tooltip, drawn.spots[0]);
        if (drawn.kind === 'area' || drawn.kind === 'region') {
          element.classList.add('is-crowded');
          continue;
        }
      }
      taken.push(element.getBoundingClientRect());
    }
  }

  private moveNote(tooltip: Tooltip, spot: NoteSpot) {
    tooltip.options.direction = spot.direction;
    tooltip.options.offset = NOTE_OFFSETS[spot.direction];
    tooltip.setLatLng(spot.at);
  }
}
