import { one, query } from "@/lib/db";
import { events, type EventRow } from "./live";
import { countRows, paged } from "./paging";
import { likeEscape, Where } from "./sql";

export const RECORD_STATES = ["active", "disputed", "retired"] as const;
export const CODE_STATES = ["active-public", "reserved-internal", "superseded", "retired"] as const;
export const RECORD_TYPES = ["address", "service-location", "landmark", "unit"] as const;

export interface Option {
  value: string;
  label: string;
}

/** Districts for filters, grouped by province name. */
export async function districtOptions(): Promise<Option[]> {
  const rows = await query<{ code: string; name: string; province: string }>(
    `select d.code, d.name, p.name as province from district d join province p on p.code = d.province_code order by p.sort_order, d.name`,
  );
  return rows.map((r) => ({ value: r.code, label: `${r.name} · ${r.province}` }));
}

/** "BI cnza 68" or "BICNZA68" become the code prefix "BI-CNZA-68"; anything else is not a code. */
export function codePrefix(input: string): string | null {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^(AN|BI|RM)([A-Z]{0,4})(\d{0,4})$/.exec(compact);
  if (!m) return null;
  const [, region, letters, digits] = m;
  if (!letters) return region;
  if (letters.length < 4) return `${region}-${letters}`;
  return digits ? `${region}-${letters}-${digits}` : `${region}-${letters}`;
}

export interface AddressRow {
  id: number;
  code: string | null;
  codeState: string | null;
  label: string;
  district: string;
  recordType: string;
  state: string;
  version: number;
  updatedAt: string;
}

export async function listAddresses(f: { q: string | null; state: string | null; codeState: string | null; type: string | null; district: string | null }, page: number, size: number) {
  const w = new Where();
  if (f.q) {
    const prefix = codePrefix(f.q);
    if (prefix) w.add((p) => `a.code like ${p}`, `${likeEscape(prefix)}%`);
    else w.add((p) => `lower(unaccent(v.label)) like lower(unaccent(${p}))`, `%${likeEscape(f.q)}%`);
  }
  if (f.state) w.add((p) => `r.lifecycle_state = ${p}`, f.state);
  if (f.codeState) w.add((p) => `a.code_state = ${p}`, f.codeState);
  if (f.type) w.add((p) => `r.record_type = ${p}`, f.type);
  if (f.district) w.add((p) => `r.district_code = ${p}`, f.district);
  const from = `
    from location_record r
    join location_record_version v on v.record_id = r.id and v.recorded_to is null
    left join lateral (
      select code, code_state from public_code_alias x where x.record_id = r.id
      order by (x.code_state in ('active-public', 'reserved-internal')) desc, x.id desc limit 1
    ) a on true
    join district d on d.code = r.district_code
    where ${w}`;
  const n = w.params.length;
  const result = await paged({
    page,
    size,
    rows: (offset) =>
      query(
        `select r.id, a.code, a.code_state, v.label, d.name as district, r.record_type, r.lifecycle_state, r.current_version, r.updated_at
         ${from} order by r.updated_at desc, r.id desc limit $${n + 1} offset $${n + 2}`,
        [...w.params, size, offset],
      ),
    count: () => countRows(from, w.params),
  });
  return {
    total: result.total,
    capped: result.capped,
    page: result.page,
    rows: result.rows.map(
      (r): AddressRow => ({
        id: Number(r.id),
        code: r.code,
        codeState: r.code_state,
        label: r.label,
        district: r.district,
        recordType: r.record_type,
        state: r.lifecycle_state,
        version: r.current_version,
        updatedAt: new Date(r.updated_at).toISOString(),
      }),
    ),
  };
}

export interface RecordDetail {
  id: number;
  code: string;
  /** The code the visitor asked for, when it is no longer this record's live code. */
  askedCode: string | null;
  codeState: string;
  recordType: string;
  state: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  label: string;
  lng: number;
  lat: number;
  captureMethod: string;
  accuracy: number | null;
  quality: string;
  classification: string;
  district: string;
  districtCode: string;
  province: string;
  region: string;
  locality: string | null;
  street: string | null;
  footprint: GeoJSON.Geometry | null;
  entrance: [number, number] | null;
}

export async function recordByCode(code: string): Promise<RecordDetail | null> {
  const alias = await one<{ record_id: number }>(`select record_id from public_code_alias where code = $1 order by id desc limit 1`, [code]);
  if (!alias) return null;
  const r = await one(
    `select r.id, r.record_type, r.lifecycle_state, r.created_at, r.updated_at, r.current_version, r.district_code,
            v.label, st_x(v.point) as lng, st_y(v.point) as lat, v.capture_method, v.accuracy_m, v.quality_state, v.classification,
            d.name as district, p.name as province, p.region, l.name as locality, rd.name as street,
            st_asgeojson(b.footprint, 7) as footprint, st_x(b.entrance) as e_lng, st_y(b.entrance) as e_lat,
            a.code, a.code_state
     from location_record r
     join location_record_version v on v.record_id = r.id and v.recorded_to is null
     join district d on d.code = r.district_code
     join province p on p.code = d.province_code
     left join locality l on l.id = r.locality_id
     left join road rd on rd.id = r.road_id
     left join building b on b.id = r.building_id
     left join lateral (
       select code, code_state from public_code_alias x where x.record_id = r.id
       order by (x.code_state in ('active-public', 'reserved-internal')) desc, x.id desc limit 1
     ) a on true
     where r.id = $1`,
    [alias.record_id],
  );
  if (!r) return null;
  return {
    id: Number(r.id),
    code: r.code,
    askedCode: r.code === code ? null : code,
    codeState: r.code_state,
    recordType: r.record_type,
    state: r.lifecycle_state,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    version: r.current_version,
    label: r.label,
    lng: Number(r.lng),
    lat: Number(r.lat),
    captureMethod: r.capture_method,
    accuracy: r.accuracy_m === null ? null : Number(r.accuracy_m),
    quality: r.quality_state,
    classification: r.classification,
    district: r.district,
    districtCode: r.district_code,
    province: r.province,
    region: r.region,
    locality: r.locality,
    street: r.street,
    footprint: r.footprint ? JSON.parse(r.footprint) : null,
    entrance: r.e_lng === null ? null : [Number(r.e_lng), Number(r.e_lat)],
  };
}

export interface VersionRow {
  version: number;
  label: string;
  state: string;
  reason: string | null;
  quality: string;
  from: string;
  to: string | null;
}

export interface CodeRow {
  code: string;
  state: string;
  issuedAt: string;
  changedAt: string;
}

export interface EvidenceRow {
  id: number;
  kind: string;
  size: number;
  classification: string;
  retention: string;
  sha256: string;
  capturedAt: string;
  owner: string;
}

export interface ReleaseItemRow {
  releaseNo: string;
  type: string;
  state: string;
  projection: string;
  version: number;
  publishedAt: string | null;
}

export interface CaseRow {
  caseNo: string;
  kind: "correction" | "dispute";
  type: string;
  state: string;
  openedAt: string;
}

export interface Neighbour {
  code: string;
  label: string;
  distance: number;
  lng: number;
  lat: number;
}

/** How many events the record page previews before pointing at the paged activity log. */
export const HISTORY_PREVIEW = 8;

/**
 * Audit-event filter (alias e) for everything that belongs to one record. `id` is the placeholder
 * holding the record id. An explicit list of the record's subjects lets the planner walk the
 * subject index once per subject instead of scanning the whole log.
 */
export const recordSubjects = (id: string) => `(e.subject_kind, e.subject_id) in (
         select 'location_record', ${id}::bigint
         union all select 'public_code_alias', id from public_code_alias where record_id = ${id}
         union all select 'intake_case', id from intake_case where record_id = ${id}
         union all select 'field_assignment', f.id from field_assignment f join intake_case i on i.id = f.intake_case_id where i.record_id = ${id}
         union all select 'correction_case', id from correction_case where record_id = ${id}
         union all select 'dispute_case', id from dispute_case where record_id = ${id}
       )`;

/** The record id behind a code, following retired codes to their record. */
export async function recordIdByCode(code: string): Promise<number | null> {
  const alias = await one<{ record_id: number }>(`select record_id from public_code_alias where code = $1 order by id desc limit 1`, [code]);
  return alias ? Number(alias.record_id) : null;
}

/** Everything that hangs off one record: versions, codes, history preview, evidence, releases, cases. */
export async function recordParts(recordId: number) {
  const [versions, codes, history, historyTotal, evidence, releases, cases, origin, neighbours] = await Promise.all([
    query(
      `select version_no, label, lifecycle_state, change_reason, quality_state, recorded_from, recorded_to
       from location_record_version where record_id = $1 order by version_no desc`,
      [recordId],
    ),
    query(`select code, code_state, issued_at, state_changed_at from public_code_alias where record_id = $1 order by id desc`, [recordId]),
    events(recordSubjects("$1"), [recordId], HISTORY_PREVIEW, "desc"),
    one<{ n: number }>(`select count(*)::int as n from audit_event e where ${recordSubjects("$1")}`, [recordId]),
    query(
      `select o.id, o.evidence_kind, o.size_bytes, o.classification, o.retention_state, o.sha256, o.captured_at,
              coalesce(f.assignment_no, i.case_no, c.case_no) as owner
       from evidence_object o
       left join field_assignment f on o.owner_kind = 'field_assignment' and f.id = o.owner_id
       left join intake_case i on o.owner_kind = 'intake_case' and i.id = o.owner_id
       left join correction_case c on o.owner_kind = 'correction_case' and c.id = o.owner_id
       where (o.owner_kind = 'intake_case' and o.owner_id in (select id from intake_case where record_id = $1))
          or (o.owner_kind = 'field_assignment' and o.owner_id in (select f2.id from field_assignment f2 join intake_case i2 on i2.id = f2.intake_case_id where i2.record_id = $1))
          or (o.owner_kind = 'correction_case' and o.owner_id in (select id from correction_case where record_id = $1))
       order by o.captured_at desc`,
      [recordId],
    ),
    query(
      `select pr.release_no, pr.projection_type, pr.release_state, i.projection_state, v.version_no, pr.published_at
       from publication_release_item i
       join publication_release pr on pr.id = i.release_id
       join location_record_version v on v.id = i.record_version_id
       where v.record_id = $1 order by pr.cut_at desc limit 50`,
      [recordId],
    ),
    query(
      `select case_no, 'correction' as kind, correction_type as type, case_state, submitted_at from correction_case where record_id = $1
       union all
       select case_no, 'dispute', dispute_type, case_state, submitted_at from dispute_case where record_id = $1
       order by submitted_at desc`,
      [recordId],
    ),
    one<{ case_no: string }>(`select case_no from intake_case where record_id = $1 order by submitted_at limit 1`, [recordId]),
    query(
      `select a.code, v.label, st_x(v.point) as lng, st_y(v.point) as lat,
              st_distance(v.point::geography, me.point::geography) as distance
       from location_record_version me
       join lateral (
         select v2.record_id, v2.label, v2.point from location_record_version v2
         where v2.recorded_to is null and v2.record_id <> me.record_id
         order by v2.point <-> me.point limit 6
       ) v on true
       join public_code_alias a on a.record_id = v.record_id and a.code_state in ('active-public', 'reserved-internal')
       where me.record_id = $1 and me.recorded_to is null
       order by distance`,
      [recordId],
    ),
  ]);
  return {
    versions: versions.map(
      (v): VersionRow => ({
        version: v.version_no,
        label: v.label,
        state: v.lifecycle_state,
        reason: v.change_reason,
        quality: v.quality_state,
        from: new Date(v.recorded_from).toISOString(),
        to: v.recorded_to ? new Date(v.recorded_to).toISOString() : null,
      }),
    ),
    codes: codes.map((c): CodeRow => ({ code: c.code, state: c.code_state, issuedAt: new Date(c.issued_at).toISOString(), changedAt: new Date(c.state_changed_at).toISOString() })),
    history: history as EventRow[],
    historyTotal: historyTotal?.n ?? history.length,
    evidence: evidence.map(
      (o): EvidenceRow => ({
        id: Number(o.id),
        kind: o.evidence_kind,
        size: o.size_bytes,
        classification: o.classification,
        retention: o.retention_state,
        sha256: o.sha256,
        capturedAt: new Date(o.captured_at).toISOString(),
        owner: o.owner,
      }),
    ),
    releases: releases.map(
      (r): ReleaseItemRow => ({
        releaseNo: r.release_no,
        type: r.projection_type,
        state: r.release_state,
        projection: r.projection_state,
        version: r.version_no,
        publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null,
      }),
    ),
    cases: cases.map((c): CaseRow => ({ caseNo: c.case_no, kind: c.kind, type: c.type, state: c.case_state, openedAt: new Date(c.submitted_at).toISOString() })),
    origin: origin?.case_no ?? null,
    neighbours: neighbours.map((n): Neighbour => ({ code: n.code, label: n.label, distance: Math.round(Number(n.distance)), lng: Number(n.lng), lat: Number(n.lat) })),
  };
}
