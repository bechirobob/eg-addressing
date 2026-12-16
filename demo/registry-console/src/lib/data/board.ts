import { query } from "@/lib/db";
import { TODAY } from "./sql";

// Reads for the overview board. Every figure here is derived from the simulated register; the
// projection is a straight line at the recent pace, labelled as such wherever it is shown.

/** A read kept for a while in this server process, shared by every request inside the window. */
function cached<T>(ttlMs: number, load: () => Promise<T>): () => Promise<T> {
  let entry: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (entry && Date.now() - entry.at < ttlMs) return entry.value;
    const value = load();
    entry = { at: Date.now(), value };
    value.catch(() => {
      entry = null;
    });
    return value;
  };
}

export interface ProvincePace {
  code: string;
  name: string;
  /** Mapped buildings that can carry an address. */
  buildings: number;
  /** Active and disputed records. */
  addresses: number;
  last7: number;
  prev7: number;
  last14: number;
}

export const provincePace = cached(15_000, () =>
  query<ProvincePace>(`
    with added as (
      select d.province_code,
             count(*) filter (where r.lifecycle_state in ('active', 'disputed'))::int as addresses,
             count(*) filter (where r.created_at >= now() - interval '7 days')::int as last7,
             count(*) filter (where r.created_at >= now() - interval '14 days' and r.created_at < now() - interval '7 days')::int as prev7,
             count(*) filter (where r.created_at >= now() - interval '14 days')::int as last14
      from location_record r join district d on d.code = r.district_code
      group by d.province_code
    )
    select p.code, p.name,
           coalesce(b.n, 0)::int as buildings,
           coalesce(a.addresses, 0) as addresses,
           coalesce(a.last7, 0) as last7,
           coalesce(a.prev7, 0) as prev7,
           coalesce(a.last14, 0) as last14
    from province p
    left join added a on a.province_code = p.code
    left join (select province_code, count(*) as n from building where eligible group by 1) b on b.province_code = p.code
    order by p.sort_order`),
);

export interface RegisterDay {
  day: string;
  /** Records on the register at the end of the day. */
  total: number;
}

/** The register's size at the end of each day since the first record. */
export const registerLine = cached(60_000, async () => {
  const rows = await query<{ day: string; n: number }>(`
    select to_char((created_at at time zone 'Africa/Malabo')::date, 'YYYY-MM-DD') as day, count(*)::int as n
    from location_record where lifecycle_state in ('active', 'disputed')
    group by 1 order by 1`);
  let total = 0;
  return rows.map((r): RegisterDay => {
    total += r.n;
    return { day: r.day, total };
  });
});

/** Size of one light on the board's map, in degrees: about 2.2 km at this latitude. */
export const LED_STEP = 0.02;
/** Annobón is drawn as an inset at a finer grid, or the whole island would be eight lights. */
export const LED_STEP_INSET = 0.004;

/** [column, row, buildings, registered buildings] for every light that has a building under it. */
export type LedCell = [number, number, number, number];

function cellsAt(step: number, province: "AN" | null) {
  return query<{ cx: number; cy: number; b: number; r: number }>(
    `select floor(st_x(b.centroid) / $1)::int as cx,
            floor(st_y(b.centroid) / $1)::int as cy,
            count(*)::int as b,
            count(*) filter (where exists (
              select 1 from location_record r where r.building_id = b.id and r.lifecycle_state in ('active', 'disputed')
            ))::int as r
     from building b
     where b.eligible and ($2::text is null or b.province_code = $2)
     group by 1, 2`,
    [step, province],
  ).then((rows) => rows.map((r): LedCell => [r.cx, r.cy, r.b, r.r]));
}

export const ledCells = cached(60_000, async () => {
  const [main, inset] = await Promise.all([cellsAt(LED_STEP, null), cellsAt(LED_STEP_INSET, "AN")]);
  return { main, inset };
});

export interface ProvinceShape {
  code: string;
  name: string;
  /** Outer rings as [lng, lat] pairs, simplified for drawing at country scale. */
  rings: [number, number][][];
}

/** Province outlines never change while the site runs, so one read serves every visitor. */
export const provinceShapes = cached(24 * 3600_000, async () => {
  const rows = await query<{ code: string; name: string; geojson: string }>(`
    select code, name, st_asgeojson(st_simplifypreservetopology(geom, 0.002), 4) as geojson
    from province order by sort_order`);
  return rows.map((r): ProvinceShape => {
    const g = JSON.parse(r.geojson) as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const polygons = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    return { code: r.code, name: r.name, rings: polygons.map((p) => p[0] as [number, number][]) };
  });
});

export type FlowSource = "citizen-submitted" | "unverified-field" | "imported-provisional" | "registry-authority" | "other";
export type FlowOutcome = "issued" | "open" | "rejected" | "closed";

export interface FlowLink {
  source: FlowSource;
  outcome: FlowOutcome;
  n: number;
}

/** Where requests came from and what became of them, last 90 days. */
export const intakeFlow = cached(60_000, () =>
  query<FlowLink>(`
    select case when source_class in ('citizen-submitted', 'unverified-field', 'imported-provisional', 'registry-authority')
                then source_class else 'other' end as source,
           case intake_state
             when 'promoted-to-canonical' then 'issued'
             when 'rejected' then 'rejected'
             when 'closed' then 'closed'
             else 'open' end as outcome,
           count(*)::int as n
    from intake_case
    where submitted_at >= now() - interval '90 days'
    group by 1, 2`),
);

export type GateKey = "desk" | "duplicates" | "visits" | "evidence" | "release" | "corrections";

/** Items that left each step in each of the last 24 hours, oldest hour first. */
export const gateStrips = cached(30_000, async () => {
  const rows = await query<{ key: GateKey; h: number; n: number }>(`
    with moves as (
      select 'desk' as key, at from audit_event where subject_kind = 'intake_case' and from_state = 'under-review' and at >= now() - interval '24 hours'
      union all select 'duplicates', at from audit_event where subject_kind = 'intake_case' and from_state = 'duplicate-review' and at >= now() - interval '24 hours'
      union all select 'visits', at from audit_event where subject_kind = 'field_assignment' and to_state = 'field-captured' and at >= now() - interval '24 hours'
      union all select 'evidence', at from audit_event where subject_kind = 'field_assignment' and from_state = 'evidence-under-review' and at >= now() - interval '24 hours'
      union all select 'release', at from audit_event where subject_kind = 'public_code_alias' and to_state = 'active-public' and at >= now() - interval '24 hours'
      union all select 'corrections', at from audit_event where subject_kind = 'correction_case' and to_state in ('closed', 'resolved', 'rejected') and at >= now() - interval '24 hours'
    )
    select key, least(23, floor(extract(epoch from now() - at) / 3600))::int as h, count(*)::int as n
    from moves group by 1, 2`);
  const strips: Record<GateKey, number[]> = {
    desk: Array(24).fill(0),
    duplicates: Array(24).fill(0),
    visits: Array(24).fill(0),
    evidence: Array(24).fill(0),
    release: Array(24).fill(0),
    corrections: Array(24).fill(0),
  };
  // h counts hours back from now; the strip reads left to right, oldest first.
  for (const r of rows) strips[r.key][23 - r.h] = r.n;
  return strips;
});

/** The four stages the overview's statistics follow, in their fixed colour order. */
export type StatKey = "added" | "received" | "visits" | "decisions";
export const STAT_DAYS = 90;

export interface StatDay {
  day: string;
  added: number;
  received: number;
  visits: number;
  decisions: number;
}

export interface DailyStats {
  /** One row per Malabo day, oldest first, ending today. */
  days: StatDay[];
  /** Each count over the same stretch of last week's same weekday, from midnight to this time. */
  lastWeek: Record<StatKey, number>;
}

/**
 * Daily counts for the last ninety days: records added to the register, requests received, field
 * visits captured and evidence decisions made. Today's row is the day so far.
 */
export const dailyStats = cached(60_000, async (): Promise<DailyStats> => {
  const since = `${TODAY} - interval '${STAT_DAYS - 1} days'`;
  const malaboDay = (column: string) => `(${column} at time zone 'Africa/Malabo')::date`;
  const [days, lastWeek] = await Promise.all([
    query<StatDay>(`
      with span as (
        select generate_series((now() at time zone 'Africa/Malabo')::date - ${STAT_DAYS - 1}, (now() at time zone 'Africa/Malabo')::date, interval '1 day')::date as day
      ),
      a as (select ${malaboDay("created_at")} as day, count(*)::int as n from location_record where created_at >= ${since} group by 1),
      r as (select ${malaboDay("submitted_at")} as day, count(*)::int as n from intake_case where submitted_at >= ${since} group by 1),
      v as (select ${malaboDay("captured_at")} as day, count(*)::int as n from field_assignment where captured_at >= ${since} group by 1),
      e as (select ${malaboDay("reviewed_at")} as day, count(*)::int as n from field_assignment where reviewed_at >= ${since} and quality_result is not null group by 1)
      select to_char(span.day, 'YYYY-MM-DD') as day,
             coalesce(a.n, 0) as added, coalesce(r.n, 0) as received, coalesce(v.n, 0) as visits, coalesce(e.n, 0) as decisions
      from span
      left join a on a.day = span.day
      left join r on r.day = span.day
      left join v on v.day = span.day
      left join e on e.day = span.day
      order by span.day`),
    query<Record<StatKey, number>>(`
      select
        (select count(*) from location_record where created_at >= ${TODAY} - interval '7 days' and created_at < now() - interval '7 days')::int as added,
        (select count(*) from intake_case where submitted_at >= ${TODAY} - interval '7 days' and submitted_at < now() - interval '7 days')::int as received,
        (select count(*) from field_assignment where captured_at >= ${TODAY} - interval '7 days' and captured_at < now() - interval '7 days')::int as visits,
        (select count(*) from field_assignment where reviewed_at >= ${TODAY} - interval '7 days' and reviewed_at < now() - interval '7 days' and quality_result is not null)::int as decisions`),
  ]);
  return { days, lastWeek: lastWeek[0] ?? { added: 0, received: 0, visits: 0, decisions: 0 } };
});


export type GaugeKey = "coverage" | "precision" | "settled" | "firstTry";

/** A share now and over the window before it. `part` of `whole`; `before` is the earlier share, 0 to 1. */
export interface GaugeReading {
  key: GaugeKey;
  part: number;
  whole: number;
  before: number | null;
}

/** Days in each window the dials compare: the last 30 days against the 30 days before. */
export const GAUGE_DAYS = 30;

/**
 * Four shares that say how well the register is working, each against the 30 days before:
 * buildings with an address; field points fixed to within 5 m, the width of a code's square;
 * requests closed in the window that ended with an address; first visits whose evidence passed.
 */
export const serviceGauges = cached(60_000, async (): Promise<GaugeReading[]> => {
  const rows = await query<Record<string, number>>(`
    with w as (select now() - interval '30 days' as mid, now() - interval '60 days' as start)
    select
      (select count(*) from location_record where lifecycle_state in ('active', 'disputed'))::int as register,
      (select count(*) from location_record, w where lifecycle_state in ('active', 'disputed') and created_at < w.mid)::int as register_before,
      (select count(*) from building where eligible)::int as buildings,
      (select count(*) filter (where accuracy_m <= 5) from field_assignment, w where captured_at >= w.mid)::int as precise,
      (select count(*) from field_assignment, w where captured_at >= w.mid and accuracy_m is not null)::int as captured,
      (select count(*) filter (where accuracy_m <= 5) from field_assignment, w where captured_at >= w.start and captured_at < w.mid)::int as precise_before,
      (select count(*) from field_assignment, w where captured_at >= w.start and captured_at < w.mid and accuracy_m is not null)::int as captured_before,
      (select count(*) filter (where intake_state = 'promoted-to-canonical') from intake_case, w where closed_at >= w.mid)::int as settled,
      (select count(*) from intake_case, w where closed_at >= w.mid)::int as closed,
      (select count(*) filter (where intake_state = 'promoted-to-canonical') from intake_case, w where closed_at >= w.start and closed_at < w.mid)::int as settled_before,
      (select count(*) from intake_case, w where closed_at >= w.start and closed_at < w.mid)::int as closed_before,
      (select count(*) filter (where quality_result in ('passed', 'passed-with-warning')) from field_assignment, w
        where attempt = 1 and quality_result in ('passed', 'passed-with-warning', 'failed') and reviewed_at >= w.mid)::int as passed,
      (select count(*) from field_assignment, w
        where attempt = 1 and quality_result in ('passed', 'passed-with-warning', 'failed') and reviewed_at >= w.mid)::int as reviewed,
      (select count(*) filter (where quality_result in ('passed', 'passed-with-warning')) from field_assignment, w
        where attempt = 1 and quality_result in ('passed', 'passed-with-warning', 'failed') and reviewed_at >= w.start and reviewed_at < w.mid)::int as passed_before,
      (select count(*) from field_assignment, w
        where attempt = 1 and quality_result in ('passed', 'passed-with-warning', 'failed') and reviewed_at >= w.start and reviewed_at < w.mid)::int as reviewed_before`);
  const r = rows[0];
  const share = (part: number, whole: number) => (whole > 0 ? part / whole : null);
  return [
    { key: "coverage", part: r.register, whole: r.buildings, before: share(r.register_before, r.buildings) },
    { key: "precision", part: r.precise, whole: r.captured, before: share(r.precise_before, r.captured_before) },
    { key: "settled", part: r.settled, whole: r.closed, before: share(r.settled_before, r.closed_before) },
    { key: "firstTry", part: r.passed, whole: r.reviewed, before: share(r.passed_before, r.reviewed_before) },
  ];
});
