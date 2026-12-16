"""National location code, the short public address shown to citizens.

Format: {region}-{area}-{spot}, for example BI-CNZA-6847.

  region  AN (Annobon), BI (Bioko) or RM (Rio Muni). Each region is a grid on a
          transverse Mercator projection of WGS84 centred on 8.5 degrees east.
  area    four letters naming a 500 m square inside the region, counted in
          base 22 from the south-west corner, row by row.
  spot    four digits naming a 5 m square inside the area: two for the row
          (south to north), two for the column (west to east).

This is a port of the reference implementation in the census app
(src/lib/addressing/location-code.ts). Constants, maths and rounding match it.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any

LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ'
AREA_LETTERS = 4
SPOT_METRES = 5
AREA_METRES = 500
SPOTS_PER_SIDE = AREA_METRES // SPOT_METRES

LOCATION_CODE_PATTERN = re.compile(
    rf'^(AN|BI|RM)[- \t]*([{LETTERS}]{{{AREA_LETTERS}}})[- \t]*([0-9]{{4}})$',
    re.IGNORECASE,
)


@dataclass(frozen=True)
class _Grid:
    prefix: str
    west: int
    south: int
    columns: int
    rows: int


GRIDS: tuple[_Grid, ...] = (
    _Grid('AN', 63_000, 40_000, 78, 84),
    _Grid('BI', 375_000, 557_000, 174, 190),
    _Grid('RM', 472_000, 302_000, 524, 380),
)

_RAD = math.pi / 180
_A = 6_378_137
_E2 = 0.0066943799901413165
_E4 = _E2 * _E2
_E6 = _E4 * _E2
_EP2 = _E2 / (1 - _E2)
_K0 = 0.9996
_FALSE_EAST = 400_000
_FALSE_NORTH = 220_000
CENTRAL_MERIDIAN = 8.5


def _project(lat_rad: float, d_lon_rad: float) -> tuple[float, float]:
    sin = math.sin(lat_rad)
    cos = math.cos(lat_rad)
    nu = _A / math.sqrt(1 - _E2 * sin * sin)
    tan = math.tan(lat_rad)
    t = tan * tan
    c = _EP2 * cos * cos
    a1 = cos * d_lon_rad
    a2 = a1 * a1
    m = _A * (
        (1 - _E2 / 4 - (3 * _E4) / 64 - (5 * _E6) / 256) * lat_rad
        - 0.002514607060518705 * math.sin(2 * lat_rad)
        + 2.6390465943376213e-6 * math.sin(4 * lat_rad)
        - ((35 * _E6) / 3072) * math.sin(6 * lat_rad)
    )
    east = _FALSE_EAST + _K0 * nu * a1 * (
        1 + ((1 - t + c) * a2) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * _EP2) * a2 * a2) / 120
    )
    north = _FALSE_NORTH + _K0 * (
        m
        + nu
        * tan
        * a2
        * (1 / 2 + ((5 - t + 9 * c + 4 * c * c) * a2) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * _EP2) * a2 * a2) / 720)
    )
    return east, north


def _unproject(east: float, north: float) -> tuple[float, float] | None:
    """Grid metres back to (latitude, longitude), refined from a first guess."""
    scale = _A * _K0
    lat = (north - _FALSE_NORTH) / scale
    d_lon = (east - _FALSE_EAST) / scale
    for _ in range(8):
        pe, pn = _project(lat, d_lon)
        de = east - pe
        dn = north - pn
        if abs(de) < 0.001 and abs(dn) < 0.001:
            return lat / _RAD, CENTRAL_MERIDIAN + d_lon / _RAD
        lat += dn / scale
        d_lon += de / scale
    return None


def _area_letters(index: int) -> str:
    rest = index - 1
    out = ''
    for _ in range(AREA_LETTERS):
        out = LETTERS[rest % len(LETTERS)] + out
        rest //= len(LETTERS)
    return out


def _area_index(letters: str) -> int:
    total = 0
    for ch in letters.upper():
        total = total * len(LETTERS) + LETTERS.index(ch)
    return 1 + total


def _format(grid: _Grid, area: int, row: int, column: int) -> str:
    return f'{grid.prefix}-{_area_letters(area)}-{row:02d}{column:02d}'


def encode(latitude: float, longitude: float) -> str | None:
    """The code for a point, or None outside the three national grids."""
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None
    east, north = _project(lat * _RAD, (lon - CENTRAL_MERIDIAN) * _RAD)
    grid = next(
        (
            g
            for g in GRIDS
            if g.west <= east < g.west + g.columns * AREA_METRES and g.south <= north < g.south + g.rows * AREA_METRES
        ),
        None,
    )
    if grid is None:
        return None
    x = math.floor((east - grid.west) / SPOT_METRES)
    y = math.floor((north - grid.south) / SPOT_METRES)
    area_column = x // SPOTS_PER_SIDE
    area_row = y // SPOTS_PER_SIDE
    return _format(grid, 1 + area_row * grid.columns + area_column, y % SPOTS_PER_SIDE, x % SPOTS_PER_SIDE)


@dataclass(frozen=True)
class DecodedLocationCode:
    code: str
    region: str
    area: str
    spot: str
    latitude: float
    longitude: float
    spot_bounds: dict[str, float]
    area_bounds: dict[str, float]

    def as_dict(self) -> dict[str, Any]:
        return {
            'code': self.code,
            'region': self.region,
            'area': self.area,
            'spot': self.spot,
            'latitude': round(self.latitude, 7),
            'longitude': round(self.longitude, 7),
            'bbox': {key: round(value, 7) for key, value in self.spot_bounds.items()},
            'area_bbox': {key: round(value, 7) for key, value in self.area_bounds.items()},
        }


def _bounds(west: float, south: float, size: float) -> dict[str, float] | None:
    corners = [
        _unproject(west, south),
        _unproject(west + size, south),
        _unproject(west, south + size),
        _unproject(west + size, south + size),
    ]
    if any(corner is None for corner in corners):
        return None
    lats = [corner[0] for corner in corners if corner]
    lons = [corner[1] for corner in corners if corner]
    return {'south': min(lats), 'west': min(lons), 'north': max(lats), 'east': max(lons)}


def normalize(value: str) -> str | None:
    """Canonical upper-case form of a code typed with any dashes or spaces, or None when invalid."""
    decoded = decode(value)
    return decoded.code if decoded else None


def is_location_code(value: str) -> bool:
    return normalize(value) is not None


def decode(value: str) -> DecodedLocationCode | None:
    """Reads a code typed with or without dashes; None when it is not a valid location code."""
    if not isinstance(value, str):
        return None
    text = value.strip()
    match = LOCATION_CODE_PATTERN.match(text) if len(text) < 40 else None
    if not match:
        return None
    prefix, letters, digits = match.groups()
    grid = next((g for g in GRIDS if g.prefix == prefix.upper()), None)
    if grid is None:
        return None
    area = _area_index(letters)
    if area < 1 or area > grid.columns * grid.rows:
        return None
    row = int(digits[:2])
    column = int(digits[2:])
    cell = area - 1
    area_west = grid.west + (cell % grid.columns) * AREA_METRES
    area_south = grid.south + (cell // grid.columns) * AREA_METRES
    east = area_west + column * SPOT_METRES
    north = area_south + row * SPOT_METRES
    centre = _unproject(east + SPOT_METRES / 2, north + SPOT_METRES / 2)
    spot_bounds = _bounds(east, north, SPOT_METRES)
    area_bounds = _bounds(area_west, area_south, AREA_METRES)
    if centre is None or spot_bounds is None or area_bounds is None:
        return None
    code = _format(grid, area, row, column)
    _, area_part, spot = code.split('-')
    return DecodedLocationCode(
        code=code,
        region=grid.prefix,
        area=area_part,
        spot=spot,
        latitude=centre[0],
        longitude=centre[1],
        spot_bounds=spot_bounds,
        area_bounds=area_bounds,
    )
