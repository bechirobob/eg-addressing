// National location code, the public address format: {region}-{area}-{spot}, for example
// BI-CNZA-6847. The same algorithm runs in the API (services/api/app/location_code.py); both are
// checked against codes read from the live citizen site (scripts/location-code-guard.mjs).
//
//   region  AN (Annobón), BI (Bioko) or RM (Río Muni), each a grid on a transverse Mercator
//           projection of WGS84 centred on 8.5°E.
//   area    four letters naming a 500 m square inside the region, counted in base 22 from the
//           south-west corner, row by row.
//   spot    four digits naming a 5 m square inside the area: two for the row (south to north),
//           two for the column (west to east).

const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ';
const AREA_LETTERS = 4;
const SPOT_METRES = 5;
const AREA_METRES = 500;
const SPOTS_PER_SIDE = AREA_METRES / SPOT_METRES;

export const LOCATION_CODE_PATTERN = new RegExp(`^(AN|BI|RM)[- \\t]*([${LETTERS}]{${AREA_LETTERS}})[- \\t]*([0-9]{4})$`, 'i');

export type Region = 'AN' | 'BI' | 'RM';

/** The code the public pages use as their example, a 5 m square in Malabo. */
export const EXAMPLE_LOCATION_CODE = 'BI-CNZA-6847';

interface Grid {
  prefix: Region;
  west: number;
  south: number;
  columns: number;
  rows: number;
}

const GRIDS: Grid[] = [
  { prefix: 'AN', west: 63_000, south: 40_000, columns: 78, rows: 84 },
  { prefix: 'BI', west: 375_000, south: 557_000, columns: 174, rows: 190 },
  { prefix: 'RM', west: 472_000, south: 302_000, columns: 524, rows: 380 },
];

// Transverse Mercator on the WGS84 ellipsoid.
const RAD = Math.PI / 180;
const A = 6_378_137;
const E2 = 0.0066943799901413165;
const E4 = E2 * E2;
const E6 = E4 * E2;
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const FALSE_EAST = 400_000;
const FALSE_NORTH = 220_000;
const CENTRAL_MERIDIAN = 8.5;

function project(latRad: number, dLonRad: number) {
  const sin = Math.sin(latRad);
  const cos = Math.cos(latRad);
  const nu = A / Math.sqrt(1 - E2 * sin * sin);
  const tan = Math.tan(latRad);
  const t = tan * tan;
  const c = EP2 * cos * cos;
  const a1 = cos * dLonRad;
  const a2 = a1 * a1;
  const m =
    A *
    ((1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256) * latRad -
      0.002514607060518705 * Math.sin(2 * latRad) +
      2.6390465943376213e-6 * Math.sin(4 * latRad) -
      ((35 * E6) / 3072) * Math.sin(6 * latRad));
  return {
    east: FALSE_EAST + K0 * nu * a1 * (1 + ((1 - t + c) * a2) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP2) * a2 * a2) / 120),
    north:
      FALSE_NORTH +
      K0 * (m + nu * tan * a2 * (1 / 2 + ((5 - t + 9 * c + 4 * c * c) * a2) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * EP2) * a2 * a2) / 720)),
  };
}

/** Grid metres back to latitude and longitude, refined from a first guess. */
function unproject(east: number, north: number): { latitude: number; longitude: number } | null {
  const scale = A * K0;
  let lat = (north - FALSE_NORTH) / scale;
  let dLon = (east - FALSE_EAST) / scale;
  for (let i = 0; i < 8; i++) {
    const p = project(lat, dLon);
    const de = east - p.east;
    const dn = north - p.north;
    if (Math.abs(de) < 0.001 && Math.abs(dn) < 0.001) return { latitude: lat / RAD, longitude: CENTRAL_MERIDIAN + dLon / RAD };
    lat += dn / scale;
    dLon += de / scale;
  }
  return null;
}

function areaLetters(index: number): string {
  let rest = index - 1;
  let out = '';
  for (let i = 0; i < AREA_LETTERS; i++) {
    out = LETTERS[rest % LETTERS.length] + out;
    rest = Math.floor(rest / LETTERS.length);
  }
  return out;
}

function areaIndex(letters: string): number {
  return 1 + [...letters.toUpperCase()].reduce((total, ch) => total * LETTERS.length + LETTERS.indexOf(ch), 0);
}

function format(grid: Grid, area: number, row: number, column: number): string {
  return [grid.prefix, areaLetters(area), String(row).padStart(2, '0') + String(column).padStart(2, '0')].join('-');
}

/** The code for a point, or null outside the three national grids. */
export function encodeLocationCode(latitude: number, longitude: number): string | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const { east, north } = project(latitude * RAD, (longitude - CENTRAL_MERIDIAN) * RAD);
  const grid = GRIDS.find((g) => east >= g.west && east < g.west + g.columns * AREA_METRES && north >= g.south && north < g.south + g.rows * AREA_METRES);
  if (!grid) return null;
  const x = Math.floor((east - grid.west) / SPOT_METRES);
  const y = Math.floor((north - grid.south) / SPOT_METRES);
  const areaColumn = Math.floor(x / SPOTS_PER_SIDE);
  const areaRow = Math.floor(y / SPOTS_PER_SIDE);
  return format(grid, 1 + areaRow * grid.columns + areaColumn, y % SPOTS_PER_SIDE, x % SPOTS_PER_SIDE);
}

export interface DecodedLocationCode {
  code: string;
  region: Region;
  area: string;
  spot: string;
  /** Row and column of the spot inside its area, 0 to 99. */
  row: number;
  column: number;
  /** Centre of the 5 m spot. */
  latitude: number;
  longitude: number;
  /** South-west corner of the spot and of its area, in grid metres. */
  spotEast: number;
  spotNorth: number;
  areaEast: number;
  areaNorth: number;
}

/** Reads a code typed with or without dashes; null when it is not a valid national location code. */
export function decodeLocationCode(input: string): DecodedLocationCode | null {
  const match = input.trim().length < 40 ? LOCATION_CODE_PATTERN.exec(input.trim()) : null;
  if (!match) return null;
  const [, prefix, letters, digits] = match;
  const grid = GRIDS.find((g) => g.prefix === prefix.toUpperCase());
  if (!grid) return null;
  const area = areaIndex(letters);
  if (area < 1 || area > grid.columns * grid.rows) return null;
  const row = Number(digits.slice(0, 2));
  const column = Number(digits.slice(2));
  const cell = area - 1;
  const east = grid.west + (cell % grid.columns) * AREA_METRES + column * SPOT_METRES;
  const north = grid.south + Math.floor(cell / grid.columns) * AREA_METRES + row * SPOT_METRES;
  const point = unproject(east + SPOT_METRES / 2, north + SPOT_METRES / 2);
  if (!point) return null;
  const code = format(grid, area, row, column);
  const [, areaPart, spot] = code.split('-');
  return {
    code,
    region: grid.prefix,
    area: areaPart,
    spot,
    row,
    column,
    ...point,
    spotEast: east,
    spotNorth: north,
    areaEast: east - column * SPOT_METRES,
    areaNorth: north - row * SPOT_METRES,
  };
}

export type LatLng = [number, number];

/** A grid rectangle as four latitude and longitude corners, south-west first, counter-clockwise. */
function gridRectangle(east: number, north: number, width: number, height: number): LatLng[] {
  return [
    [east, north],
    [east + width, north],
    [east + width, north + height],
    [east, north + height],
  ].map(([e, n]) => {
    const point = unproject(e, n);
    return point ? ([point.latitude, point.longitude] as LatLng) : ([0, 0] as LatLng);
  });
}

/** The 5 m square a code names. */
export function spotOutline(decoded: DecodedLocationCode): LatLng[] {
  return gridRectangle(decoded.spotEast, decoded.spotNorth, SPOT_METRES, SPOT_METRES);
}

/** The 500 m area a code's letters name. */
export function areaOutline(decoded: DecodedLocationCode): LatLng[] {
  return gridRectangle(decoded.areaEast, decoded.areaNorth, AREA_METRES, AREA_METRES);
}

/** The row (south to north) or column (west to east) of 5 m squares a code's spot sits in. */
export function spotBand(decoded: DecodedLocationCode, band: 'row' | 'column'): LatLng[] {
  return band === 'row'
    ? gridRectangle(decoded.areaEast, decoded.spotNorth, AREA_METRES, SPOT_METRES)
    : gridRectangle(decoded.spotEast, decoded.areaNorth, SPOT_METRES, AREA_METRES);
}

/** The whole grid of one region. */
export function regionOutline(region: Region): LatLng[] {
  const grid = GRIDS.find((g) => g.prefix === region);
  if (!grid) return [];
  return gridRectangle(grid.west, grid.south, grid.columns * AREA_METRES, grid.rows * AREA_METRES);
}

/**
 * Lines of the 5 m spot grid inside one area, every `step` spots, as start and end points. Over
 * 500 m the projected lines are straight to well under a centimetre, so two points draw each one.
 */
export function spotGridLines(decoded: DecodedLocationCode, step = 1): LatLng[][] {
  const lines: LatLng[][] = [];
  for (let i = 0; i <= SPOTS_PER_SIDE; i += step) {
    const offset = i * SPOT_METRES;
    const vertical = [unproject(decoded.areaEast + offset, decoded.areaNorth), unproject(decoded.areaEast + offset, decoded.areaNorth + AREA_METRES)];
    const horizontal = [unproject(decoded.areaEast, decoded.areaNorth + offset), unproject(decoded.areaEast + AREA_METRES, decoded.areaNorth + offset)];
    for (const pair of [vertical, horizontal]) {
      if (pair[0] && pair[1]) lines.push(pair.map((point) => [point!.latitude, point!.longitude] as LatLng));
    }
  }
  return lines;
}

/** Lines of the 500 m area grid around a code's area, `reach` areas out on every side. */
export function areaGridLines(decoded: DecodedLocationCode, reach: number): LatLng[][] {
  const west = decoded.areaEast - reach * AREA_METRES;
  const south = decoded.areaNorth - reach * AREA_METRES;
  const size = (2 * reach + 1) * AREA_METRES;
  const lines: LatLng[][] = [];
  for (let i = 0; i <= 2 * reach + 1; i++) {
    const offset = i * AREA_METRES;
    for (const pair of [
      [unproject(west + offset, south), unproject(west + offset, south + size)],
      [unproject(west, south + offset), unproject(west + size, south + offset)],
    ]) {
      if (pair[0] && pair[1]) lines.push(pair.map((point) => [point!.latitude, point!.longitude] as LatLng));
    }
  }
  return lines;
}

export const SPOT_SIZE_METRES = SPOT_METRES;
export const AREA_SIZE_METRES = AREA_METRES;

export const REGION_NAMES: Record<Region, string> = {
  AN: 'Annobón',
  BI: 'Bioko',
  RM: 'Río Muni',
};

/** The parts of a code, read aloud one character at a time. */
export function spellLocationCode(code: string): string {
  return code
    .split('-')
    .map((part) => part.split('').join(' '))
    .join(', ');
}
