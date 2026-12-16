import { one, query } from "@/lib/db";
import { TODAY } from "./sql";

/** Live codes counted by their 500 m area (the first two parts of the code). */
export async function areaCounts(): Promise<[string, number][]> {
  const rows = await query<{ area: string; n: number }>(
    `select left(code, 7) as area, count(*)::int as n from public_code_alias
     where code_state in ('active-public', 'reserved-internal') group by 1`,
  );
  return rows.map((r) => [r.area, r.n]);
}

export interface Bbox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Parses "west,south,east,north" and refuses boxes outside the country or too large to list. */
export function parseBbox(value: string | null, maxSpan = 0.12): Bbox | null {
  if (!value) return null;
  const parts = value.split(",").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [west, south, east, north] = parts;
  if (west >= east || south >= north) return null;
  if (east - west > maxSpan || north - south > maxSpan) return null;
  if (west < 5 || east > 12 || south < -2 || north > 4.5) return null;
  return { west, south, east, north };
}

/** [lng, lat, kind, state, id, label] with kind 0 record, 1 open request, 2 field visit today. */
export type MapPoint = [number, number, 0 | 1 | 2, string, number, string];

export async function pointsInBox(box: Bbox, limit = 6000): Promise<{ points: MapPoint[]; truncated: boolean }> {
  const env = [box.west, box.south, box.east, box.north];
  const records = await query<{ lng: number; lat: number; state: string; id: number; code: string }>(
    `select st_x(v.point) as lng, st_y(v.point) as lat, a.code_state as state, r.id, a.code
     from location_record_version v
     join location_record r on r.id = v.record_id and r.lifecycle_state in ('active', 'disputed')
     join public_code_alias a on a.record_id = r.id and a.code_state in ('active-public', 'reserved-internal')
     where v.recorded_to is null and v.point && st_makeenvelope($1, $2, $3, $4, 4326)
     limit $5`,
    [...env, limit + 1],
  );
  const requests = await query<{ lng: number; lat: number; state: string; id: number; case_no: string }>(
    `select st_x(point) as lng, st_y(point) as lat, intake_state as state, id, case_no from intake_case
     where closed_at is null and point && st_makeenvelope($1, $2, $3, $4, 4326) limit 1500`,
    env,
  );
  const visits = await query<{ lng: number; lat: number; state: string; id: number; case_no: string }>(
    `select st_x(coalesce(f.captured_point, i.point)) as lng, st_y(coalesce(f.captured_point, i.point)) as lat, f.assignment_state as state, i.id, i.case_no
     from field_assignment f join intake_case i on i.id = f.intake_case_id
     where f.updated_at >= ${TODAY} and coalesce(f.captured_point, i.point) && st_makeenvelope($1, $2, $3, $4, 4326) limit 1500`,
    env,
  );
  const points: MapPoint[] = [
    ...records.slice(0, limit).map((r) => [round(r.lng), round(r.lat), 0, r.state, r.id, r.code] as MapPoint),
    ...requests.map((r) => [round(r.lng), round(r.lat), 1, r.state, r.id, r.case_no] as MapPoint),
    ...visits.map((r) => [round(r.lng), round(r.lat), 2, r.state, r.id, r.case_no] as MapPoint),
  ];
  return { points, truncated: records.length > limit };
}

export async function buildingsInBox(box: Bbox): Promise<{ id: number; registered: boolean; geometry: GeoJSON.Geometry }[]> {
  const rows = await query<{ id: number; registered: boolean; geom: string }>(
    `select b.id, exists (select 1 from location_record r where r.building_id = b.id and r.lifecycle_state in ('active', 'disputed')) as registered,
            st_asgeojson(b.footprint, 7) as geom
     from building b where b.footprint && st_makeenvelope($1, $2, $3, $4, 4326) limit 3000`,
    [box.west, box.south, box.east, box.north],
  );
  return rows.map((r) => ({ id: r.id, registered: r.registered, geometry: JSON.parse(r.geom) }));
}

export interface PointSummary {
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

export async function recordSummary(id: number): Promise<PointSummary | null> {
  const r = await one(
    `select a.code, v.label, r.lifecycle_state, a.code_state, d.name as district, r.record_type, r.updated_at, r.current_version
     from location_record r
     join location_record_version v on v.record_id = r.id and v.recorded_to is null
     join public_code_alias a on a.record_id = r.id and a.code_state in ('active-public', 'reserved-internal')
     join district d on d.code = r.district_code where r.id = $1`,
    [id],
  );
  if (!r) return null;
  return { kind: "record", ref: r.code, label: r.label, state: r.lifecycle_state, codeState: r.code_state, district: r.district, recordType: r.record_type, updatedAt: new Date(r.updated_at).toISOString(), version: r.current_version, source: null };
}

export async function requestSummary(id: number): Promise<PointSummary | null> {
  const r = await one(
    `select i.case_no, i.intake_state, i.source_class, d.name as district, i.updated_at
     from intake_case i join district d on d.code = i.district_code where i.id = $1`,
    [id],
  );
  if (!r) return null;
  return { kind: "request", ref: r.case_no, label: r.case_no, state: r.intake_state, codeState: null, district: r.district, recordType: null, updatedAt: new Date(r.updated_at).toISOString(), version: null, source: r.source_class };
}

export async function provinceOutlines(): Promise<{ code: string; name: string; geometry: GeoJSON.Geometry }[]> {
  const rows = await query<{ code: string; name: string; geom: string }>(`select code, name, st_asgeojson(geom_simple, 5) as geom from province where geom_simple is not null`);
  return rows.map((r) => ({ code: r.code, name: r.name, geometry: JSON.parse(r.geom) }));
}

const round = (n: number) => Math.round(Number(n) * 1e6) / 1e6;
