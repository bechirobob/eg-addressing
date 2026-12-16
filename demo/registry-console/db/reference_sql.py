"""Write SQL that loads the governed administrative reference package into the demo database.

Provinces, districts and municipalities come from infra/reference-data/eg-admin-units-v1.json
unchanged; the package checksum is recorded so the console can show which package it runs on.

Usage: python3 -I reference_sql.py <eg-admin-units-v1.json> > reference.sql
"""

from __future__ import annotations

import hashlib
import json
import sys

REGION = {"AN": "AN", "BN": "BI", "BS": "BI"}

# District seat used when OpenStreetMap has no boundary for a district: the place a building is
# nearest to decides its district inside its province.
SEATS = {
    "AN-D-SAN-ANTONIO-DE-PALE": "San Antonio de Palé",
    "BN-D-MALABO": "Malabo",
    "BN-D-BANEY": "Baney",
    "BS-D-LUBA": "Luba",
    "BS-D-RIABA": "Riaba",
    "CS-D-AKURENAM": "Acurenam",
    "CS-D-EVINAYONG": "Evinayong",
    "CS-D-NIEFANG": "Niefang",
    "DJ-D-OYALA": "Ciudad de la Paz",
    "DJ-D-MEBERE": "Meberé",
    "KN-D-EBIBEYIN": "Ebebiyín",
    "KN-D-MICOMISENG": "Micomeseng",
    "KN-D-NSOK-NSOMO": "Nsok Nsomo",
    "LI-D-BATA": "Bata",
    "LI-D-MBINI": "Mbini",
    "LI-D-COGO": "Cogo",
    "WN-D-ACONIBE": "Aconibe",
    "WN-D-ANISOK": "Añisoc",
    "WN-D-MONGOMO": "Mongomo",
    "WN-D-NSORK": "Nsork",
}


def q(value: str | None) -> str:
    return "null" if value is None else "'" + value.replace("'", "''") + "'"


def main() -> None:
    raw = open(sys.argv[1], "rb").read()
    package = json.loads(raw)
    records = package["records"]
    units = {u["id"]: u for u in records["admin_units"]}
    out = ["begin;"]
    out.append(
        "insert into reference_package (package_id, package_version, source, authority_status, sha256) values "
        f"({q(package['package_id'])}, {q(package['package_version'])}, {q(package['source'])}, {q(package['authority_status'])}, {q(hashlib.sha256(raw).hexdigest())});"
    )
    for order, province in enumerate(records["provinces"]):
        out.append(
            f"insert into province (code, name, region, sort_order) values ({q(province['code'])}, {q(province['name'])}, {q(REGION.get(province['code'], 'RM'))}, {order});"
        )
    for unit in records["admin_units"]:
        if unit["level"] == "district":
            parent = units[unit["parent_id"]]
            seat = SEATS.get(unit["code"])
            if seat is None:
                raise SystemExit(f"no seat for district {unit['code']}")
            out.append(
                f"insert into district (code, province_code, name, seat_name) values ({q(unit['code'])}, {q(parent['code'])}, {q(unit['name_es'])}, {q(seat)});"
            )
    for unit in records["admin_units"]:
        if unit["level"] == "municipality":
            parent = units[unit["parent_id"]]
            out.append(f"insert into municipality (code, district_code, name) values ({q(unit['code'])}, {q(parent['code'])}, {q(unit['name_es'])});")
    out.append("commit;")
    print("\n".join(out))


if __name__ == "__main__":
    main()
