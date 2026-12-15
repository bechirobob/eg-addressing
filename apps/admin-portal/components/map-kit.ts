import type { LayerGroup, Map as LeafletMap, Tooltip } from 'leaflet';

import {
  REGION_NAMES,
  SPOT_SIZE_METRES,
  areaGridLines,
  areaOutline,
  encodeLocationCode,
  regionOutline,
  spotBand,
  spotGridLines,
  spotOutline,
  type DecodedLocationCode,
  type LatLng,
  type Region,
} from '../lib/location-code';

export type LeafletModule = typeof import('leaflet');

// Each layer of a code has its own colour, as in globals.css: the region green, the 500 m area red,
// the row navy, the column teal and the 5 m square water blue. Grid lines stay neutral grey.
export const MAP_COLOURS = { region: '#1f7a3e', area: '#e32118', row: '#2a4258', column: '#12b5a6', spot: '#0073ce', grid: '#3f3f3f' } as const;

/**
 * The deepest zoom OpenStreetMap draws its tiles at. The maps stop here: past it Leaflet can only
 * enlarge the last tiles, which turns the street map soft and blocky. A 5 m square is about 17 px
 * across at this zoom.
 */
export const CLOSE_UP_ZOOM = 19;

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_SIZE = 256;

/** Malabo, around the homepage's example code BI-CNZA-6847. */
export const MALABO: LatLng = [3.7531, 8.7813];

/**
 * Moves the map's box back by less than a device pixel so it starts on a whole one. Leaflet lays
 * its tiles on whole pixels inside the box; when the box itself starts part-way through a pixel, as
 * a centred page often puts it, the browser blends every tile edge with the background and a faint
 * line runs along each one. Moving back, never forward, keeps a map at the page edge inside it.
 */
function alignToPixels(element: HTMLElement) {
  const box = element.getBoundingClientRect();
  // Where the box would be without the shift already applied.
  const left = box.left - (parseFloat(element.style.left) || 0);
  const top = box.top - (parseFloat(element.style.top) || 0);
  const ratio = window.devicePixelRatio || 1;
  const back = (value: number) => `${Math.floor(value * ratio + 0.001) / ratio - value}px`;
  const x = back(left);
  const y = back(top);
  if (element.style.left !== x) element.style.left = x;
  if (element.style.top !== y) element.style.top = y;
}

export function createBaseMap(L: LeafletModule, element: HTMLElement, options: { interactive: boolean }): LeafletMap {
  const map = L.map(element, {
    zoomControl: false,
    attributionControl: true,
    // Whole and half zoom levels only. Leaflet draws a half level with the next level's tiles
    // shrunk, which stays sharp; quarter levels would show tiles enlarged, which blurs them.
    zoomSnap: 0.5,
    zoomDelta: 1,
    // Zoom 5 still fits all three grids on a phone-sized map and goes no wider than the Gulf of Guinea.
    minZoom: 5,
    maxZoom: CLOSE_UP_ZOOM,
    // A page scroll must never turn into a map zoom; the buttons and pinch still zoom.
    scrollWheelZoom: false,
    dragging: options.interactive,
    touchZoom: options.interactive,
    doubleClickZoom: options.interactive,
    boxZoom: false,
    keyboard: options.interactive,
  }).setView(MALABO, 13);
  if (options.interactive) L.control.zoom({ position: 'bottomright' }).addTo(map);
  // The tile address the OpenStreetMap tile policy asks for; the browser caches tiles by the
  // server's headers. A ring of tiles beyond the edge stays loaded for short pans.
  L.tileLayer(TILE_URL, {
    maxZoom: CLOSE_UP_ZOOM,
    keepBuffer: 4,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  // The box can land part-way through a pixel whenever the window or the page around it changes,
  // and a sticky map moves on and off the pixel grid as the page scrolls.
  const align = () => alignToPixels(element);
  let frame = 0;
  const alignSoon = () => {
    if (!frame) {
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        align();
      });
    }
  };
  align();
  // Content above the map that loads late (pictures, fonts) moves it without a scroll.
  const page = new ResizeObserver(alignSoon);
  page.observe(document.documentElement);
  window.addEventListener('resize', alignSoon);
  window.addEventListener('scroll', alignSoon, { passive: true });
  map.on('resize moveend', align);
  map.on('unload', () => {
    page.disconnect();
    window.cancelAnimationFrame(frame);
    window.removeEventListener('resize', alignSoon);
    window.removeEventListener('scroll', alignSoon);
  });
  return map;
}

type NoteDirection = 'top' | 'right' | 'left' | 'bottom';
type NoteKind = 'region' | 'area' | 'row' | 'column' | 'spot';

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
const NOTE_PRIORITY: Record<NoteKind, number> = { spot: 0, row: 1, column: 1, area: 2, region: 3 };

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

function easeOut(share: number) {
  return 1 - (1 - share) ** 3;
}

/** How long a grid line takes to cross, and the wait before the next one starts. */
const CUT_MS = 420;
const CUT_STAGGER_MS = 45;

/** A count takes a fixed lead-in plus a little for each square it passes. */
const COUNT_BASE_MS = 500;
const COUNT_STEP_MS = 15;

/** The code as if its spot sat in row or column `index` of its area. */
function bandAt(decoded: DecodedLocationCode, which: 'row' | 'column', index: number): DecodedLocationCode {
  const row = which === 'row' ? index : decoded.row;
  const column = which === 'column' ? index : decoded.column;
  return {
    ...decoded,
    row,
    column,
    spot: String(row).padStart(2, '0') + String(column).padStart(2, '0'),
    spotEast: decoded.areaEast + column * SPOT_SIZE_METRES,
    spotNorth: decoded.areaNorth + row * SPOT_SIZE_METRES,
  };
}

/**
 * A band's note and the places it may sit. Each note stays on its own band, inside the area.
 * Spots are tried from the end of the band furthest from the square, because the square's note
 * shares the band.
 */
function bandNote(decoded: DecodedLocationCode, which: 'row' | 'column'): { html: string; spots: NoteSpot[] } {
  const [southWest, southEast, northEast, northWest] = spotBand(decoded, which);
  const squareInEast = decoded.column >= 50;
  if (which === 'column') {
    const south = between(southWest, southEast);
    const north = between(northWest, northEast);
    const sides: NoteDirection[] = squareInEast ? ['left', 'right'] : ['right', 'left'];
    const spots: NoteSpot[] = [{ at: north, direction: 'bottom' }, { at: south, direction: 'top' }];
    for (const share of [0.92, 0.08, 0.7, 0.3]) {
      for (const direction of sides) spots.push({ at: between(south, north, share), direction });
    }
    return { html: `Column <b>${decoded.spot.slice(2)}</b> from the west`, spots };
  }
  const west = between(southWest, northWest);
  const east = between(southEast, northEast);
  const shares = squareInEast ? [0.22, 0.1, 0.5, 0.78] : [0.78, 0.9, 0.5, 0.22];
  const spots: NoteSpot[] = [];
  for (const share of shares) {
    for (const direction of ['top', 'bottom'] as NoteDirection[]) spots.push({ at: between(west, east, share), direction });
  }
  return { html: `Row <b>${decoded.spot.slice(0, 2)}</b> from the south`, spots };
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** A map view: the centre and the zoom. */
export interface MapView {
  centre: LatLng;
  zoom: number;
}

/**
 * Asks the browser for the tiles of the view a flight is about to land on, so they are in its
 * cache when the map arrives. Only that one view: the tile policy allows short look-ahead and
 * forbids fetching anything a visitor is not about to see.
 */
function lookAhead(map: LeafletMap, view: MapView) {
  const zoom = Math.round(Math.min(view.zoom, CLOSE_UP_ZOOM));
  const size = map.getSize();
  const centre = map.project(view.centre, zoom);
  const scale = 2 ** (zoom - view.zoom);
  const half = { x: (size.x / 2) * scale, y: (size.y / 2) * scale };
  const last = 2 ** zoom - 1;
  const first = { x: Math.max(0, Math.floor((centre.x - half.x) / TILE_SIZE)), y: Math.max(0, Math.floor((centre.y - half.y) / TILE_SIZE)) };
  const end = { x: Math.min(last, Math.floor((centre.x + half.x) / TILE_SIZE)), y: Math.min(last, Math.floor((centre.y + half.y) / TILE_SIZE)) };
  for (let x = first.x; x <= end.x; x++) {
    for (let y = first.y; y <= end.y; y++) {
      const image = new Image();
      image.src = TILE_URL.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y));
    }
  }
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
  private readonly running = new Set<() => void>();
  private notes: DrawnNote[] = [];
  private square: LatLng[] | null = null;
  private landing: (() => void) | null = null;

  constructor(
    private readonly L: LeafletModule,
    private readonly map: LeafletMap,
  ) {
    this.group = L.layerGroup().addTo(map);
  }

  /**
   * Flies the map with the drawing and its notes hidden, and shows them again once the map lands.
   * Leaflet does not redraw vector layers during a flight: it stretches the last drawing, so lines
   * swell mid-flight and lines added mid-flight come out at the wrong scale, then snap into place
   * when the map settles. The tiles for the landing view are asked for as the flight starts.
   */
  fly(move: () => void, landing?: MapView) {
    this.landing?.();
    const container = this.map.getContainer();
    const land = () => {
      window.clearTimeout(timer);
      this.map.off('moveend', land);
      container.classList.remove('is-flying');
      if (this.landing === land) this.landing = null;
    };
    // A flight that never reports its end still shows the drawing again.
    const timer = window.setTimeout(land, 4000);
    this.landing = land;
    container.classList.add('is-flying');
    this.map.on('moveend', land);
    if (landing) lookAhead(this.map, landing);
    move();
  }

  /** The view fitBounds and flyToBounds would choose for these corners with this padding. */
  framing(corners: LatLng[], topLeft: [number, number], bottomRight: [number, number]): MapView {
    const { map } = this;
    const [southWest, northEast] = boundsOf(corners);
    const padding = this.L.point(topLeft[0] + bottomRight[0], topLeft[1] + bottomRight[1]);
    const zoom = Math.min(map.getBoundsZoom([southWest, northEast], false, padding), map.getMaxZoom());
    const south = map.project(southWest, zoom);
    const north = map.project(northEast, zoom);
    const offset = this.L.point((bottomRight[0] - topLeft[0]) / 2, (bottomRight[1] - topLeft[1]) / 2);
    const centre = map.unproject(south.add(north).divideBy(2).add(offset), zoom);
    return { centre: [centre.lat, centre.lng], zoom };
  }

  /** True when the map already shows this view, to the pixel. */
  isShowing(view: MapView) {
    const { map } = this;
    if (Math.abs(map.getZoom() - view.zoom) > 0.001) return false;
    return map.project(map.getCenter(), view.zoom).distanceTo(map.project(view.centre, view.zoom)) < 1;
  }

  clear() {
    for (const stop of this.running) stop();
    this.running.clear();
    this.group.clearLayers();
    this.notes = [];
    this.square = null;
  }

  /**
   * Runs `frame` with the time elapsed on every animation frame for `duration` milliseconds, then
   * `done`. A zero duration draws the last frame at once. The returned function stops it early.
   */
  private animate(duration: number, frame: (elapsed: number, duration: number) => void, done: () => void): () => void {
    if (duration <= 0) {
      frame(0, 0);
      done();
      return () => {};
    }
    let handle = 0;
    let start: number | null = null;
    const stop = () => {
      window.cancelAnimationFrame(handle);
      this.running.delete(stop);
    };
    const tick = (now: number) => {
      start ??= now;
      const elapsed = Math.min(duration, now - start);
      frame(elapsed, duration);
      if (elapsed < duration) {
        handle = window.requestAnimationFrame(tick);
        return;
      }
      this.running.delete(stop);
      done();
    };
    handle = window.requestAnimationFrame(tick);
    this.running.add(stop);
    return stop;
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
    // Outline only: a red tint across a whole 500 m area would wash the street map pink.
    this.L.polygon(corners, { color: MAP_COLOURS.area, weight: 2.5, fill: false, interactive: false }).addTo(this.group);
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
  grid(decoded: DecodedLocationCode, step: number, opacity = step === 1 ? 0.3 : 0.4) {
    for (const line of spotGridLines(decoded, step)) {
      this.L.polyline(line, { color: MAP_COLOURS.grid, weight: 1, opacity, interactive: false }).addTo(this.group);
    }
  }

  /** The 500 m areas around the code's own, `reach` areas out on every side. */
  areas(decoded: DecodedLocationCode, reach: number) {
    for (const line of areaGridLines(decoded, reach)) this.areaLine(line);
  }

  private areaLine(line: LatLng[]) {
    return this.L.polyline(line, { color: MAP_COLOURS.area, weight: 1.5, opacity: 0.55, interactive: false }).addTo(this.group);
  }

  /**
   * Cuts the grid into 500 m areas the way the code counts them: each line runs from the south or
   * west edge across, the lines following one another from the south-west corner. `done` runs
   * once the last line is across; the returned function stops the cut.
   */
  cutAreas(decoded: DecodedLocationCode, reach: number, still: boolean, done: () => void): () => void {
    const lines = areaGridLines(decoded, reach).map((line) => ({ line, shape: this.areaLine([line[0], line[0]]) }));
    const count = lines.length / 2;
    return this.animate(still ? 0 : CUT_MS + count * CUT_STAGGER_MS, (elapsed) => {
      lines.forEach(({ line, shape }, index) => {
        const share = still ? 1 : Math.min(1, Math.max(0, (elapsed - Math.floor(index / 2) * CUT_STAGGER_MS) / CUT_MS));
        shape.setLatLngs([line[0], between(line[0], line[1], easeOut(share))]);
      });
    }, done);
  }

  /**
   * The four-letter names of the code's area and its neighbours, `reach` areas out, each read from
   * the national grid at the middle of its square.
   */
  areaNames(decoded: DecodedLocationCode, reach: number) {
    const [southWest, southEast, , northWest] = areaOutline(decoded);
    const east: LatLng = [southEast[0] - southWest[0], southEast[1] - southWest[1]];
    const north: LatLng = [northWest[0] - southWest[0], northWest[1] - southWest[1]];
    for (let across = -reach; across <= reach; across++) {
      for (let up = -reach; up <= reach; up++) {
        const at: LatLng = [
          southWest[0] + (across + 0.5) * east[0] + (up + 0.5) * north[0],
          southWest[1] + (across + 0.5) * east[1] + (up + 0.5) * north[1],
        ];
        const name = encodeLocationCode(at[0], at[1])?.split('-')[1];
        if (!name) continue;
        const own = across === 0 && up === 0;
        this.L.tooltip({ permanent: true, direction: 'center', className: own ? 'map-name is-own' : 'map-name', opacity: 1 })
          .setLatLng(at)
          .setContent(name)
          .addTo(this.group);
      }
    }
  }

  band(decoded: DecodedLocationCode, which: 'row' | 'column', label = true) {
    // A thin edge keeps the band visible when it is only a few pixels wide.
    const shape = this.L.polygon(spotBand(decoded, which), { color: MAP_COLOURS[which], weight: 1, opacity: 1, fillColor: MAP_COLOURS[which], fillOpacity: 0.5, interactive: false }).addTo(this.group);
    if (label) {
      const { html, spots } = bandNote(decoded, which);
      this.addNote(which, html, spots);
    }
    return shape;
  }

  /**
   * Counts the row up from the area's south edge, or the column across from its west edge, one
   * 5 m square at a time from 00 to the code's own, the band and its note moving as the count
   * runs. `done` runs once the band reaches its square; the returned function stops the count.
   */
  countBand(decoded: DecodedLocationCode, which: 'row' | 'column', still: boolean, done: () => void): () => void {
    const target = which === 'row' ? decoded.row : decoded.column;
    const at = (index: number) => bandAt(decoded, which, index);
    const shape = this.band(at(0), which);
    const drawn = this.notes[this.notes.length - 1];
    let shown = 0;
    return this.animate(still ? 0 : COUNT_BASE_MS + target * COUNT_STEP_MS, (elapsed, duration) => {
      const index = Math.round(easeOut(duration ? elapsed / duration : 1) * target);
      if (index === shown) return;
      shown = index;
      const step = at(index);
      const { html, spots } = bandNote(step, which);
      shape.setLatLngs(spotBand(step, which));
      drawn.tooltip.setContent(html);
      drawn.spots = spots;
      this.moveNote(drawn.tooltip, spots[0]);
    }, done);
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
