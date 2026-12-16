"""Extract the OpenStreetMap layers the demo needs from a Geofabrik GeoPackage into CSV files.

Each geometry is written as hex WKB (the GeoPackage header is stripped), ready for
`\\copy ... with (format csv, header true)` and ST_GeomFromWKB on the PostGIS side.
Standard library only. The output is derived from OpenStreetMap data (ODbL) and is not committed.

Usage: python3 -I osm_extract.py <equatorial-guinea.gpkg> <output-dir>
"""

from __future__ import annotations

import csv
import os
import sqlite3
import struct
import sys

ENVELOPE_BYTES = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}

# layer -> (source table, extra columns)
LAYERS = {
    "admin_area": ("gis_osm_adminareas_a_free", ["osm_id", "fclass", "name"]),
    "place": ("gis_osm_places_free", ["osm_id", "fclass", "name", "population"]),
    "road": ("gis_osm_roads_free", ["osm_id", "fclass", "name", "ref"]),
    "building": ("gis_osm_buildings_a_free", ["osm_id", "type", "name"]),
    "poi": ("gis_osm_pois_free", ["osm_id", "fclass", "name"]),
    "poi_area": ("gis_osm_pois_a_free", ["osm_id", "fclass", "name"]),
}


def wkb_from_gpkg(blob: bytes) -> bytes | None:
    if blob is None or len(blob) < 8 or blob[0:2] != b"GP":
        return None
    flags = blob[3]
    if flags & 0b10000:  # empty geometry
        return None
    envelope = ENVELOPE_BYTES.get((flags >> 1) & 0b111)
    if envelope is None:
        raise ValueError(f"unknown envelope flag {flags:#x}")
    srs_id = struct.unpack("<i" if flags & 1 else ">i", blob[4:8])[0]
    if srs_id not in (4326, 100000):
        raise ValueError(f"unexpected srs_id {srs_id}")
    return blob[8 + envelope :]


def main() -> None:
    source, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    con = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    for layer, (table, columns) in LAYERS.items():
        path = os.path.join(out_dir, f"{layer}.csv")
        written = skipped = 0
        with open(path, "w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow([*columns, "wkb"])
            for row in con.execute(f'SELECT {", ".join(columns)}, geom FROM "{table}"'):
                wkb = wkb_from_gpkg(row[-1])
                if wkb is None:
                    skipped += 1
                    continue
                writer.writerow([*("" if v is None else v for v in row[:-1]), wkb.hex()])
                written += 1
        print(f"{layer}: {written} rows, {skipped} skipped -> {path}")


if __name__ == "__main__":
    main()
