import { one, query } from "@/lib/db";
import { TODAY } from "./sql";

export interface LiveCounts {
  register: number;
  addedToday: number;
  public: number;
  reserved: number;
  inProgress: number;
  receivedToday: number;
  received: number;
  visit: number;
  evidence: number;
  visitsToday: number;
  agentsOut: number;
}

export interface EventRow {
  id: number;
  at: string;
  subjectKind: string;
  subjectRef: string;
  fromState: string | null;
  toState: string;
  decisionType: string | null;
  actorKind: string;
  actorName: string | null;
  actorId: number | null;
  district: string | null;
  districtCode: string | null;
  lng: number | null;
  lat: number | null;
  href: string | null;
  detail: Record<string, unknown> | null;
}

const COUNTS_TTL_MS = 3000;
let countsCache: { at: number; value: Promise<LiveCounts> } | null = null;

export function liveCounts(): Promise<LiveCounts> {
  if (countsCache && Date.now() - countsCache.at < COUNTS_TTL_MS) return countsCache.value;
  const value = one<LiveCounts>(`
    select
      (select count(*) from location_record where lifecycle_state in ('active', 'disputed'))::int as "register",
      (select count(*) from location_record where created_at >= ${TODAY})::int as "addedToday",
      (select count(*) from public_code_alias where code_state = 'active-public')::int as "public",
      (select count(*) from public_code_alias where code_state = 'reserved-internal')::int as "reserved",
      (select count(*) from intake_case where intake_state in ('submitted', 'under-review', 'duplicate-review', 'needs-field-check'))::int as "inProgress",
      (select count(*) from intake_case where submitted_at >= ${TODAY})::int as "receivedToday",
      (select count(*) from intake_case where intake_state in ('submitted', 'under-review', 'duplicate-review'))::int as "received",
      (select count(*) from field_assignment where assignment_state in ('assigned', 'in-progress', 'needs-recapture'))::int as "visit",
      (select count(*) from field_assignment where assignment_state in ('field-captured', 'evidence-under-review', 'evidence-approved'))::int as "evidence",
      (select count(*) from field_assignment where captured_at >= ${TODAY})::int as "visitsToday",
      (select count(distinct agent_id) from field_assignment where assignment_state = 'in-progress')::int as "agentsOut"
  `).then((row) => row as LiveCounts);
  countsCache = { at: Date.now(), value };
  value.catch(() => {
    countsCache = null;
  });
  return value;
}

export async function heartbeat(): Promise<{ heartbeat: string | null; now: string; liveSince: string | null; pilotStart: string | null; steps: number | null }> {
  const row = await one<{ heartbeat: string | null; now: Date; live_since: string | null; pilot_start: string | null; steps: number | null }>(
    `select value->>'heartbeat' as heartbeat, now() as now, value->>'liveSince' as live_since, value->>'pilotStart' as pilot_start, (value->>'steps')::int as steps
     from sim_state where key = 'clock'`,
  );
  return {
    heartbeat: row?.heartbeat ?? null,
    now: (row?.now ?? new Date()).toISOString(),
    liveSince: row?.live_since ?? null,
    pilotStart: row?.pilot_start ?? null,
    steps: row?.steps ?? null,
  };
}

/**
 * Audit events with where they happened and where to read more. `where` filters the event rows
 * (alias e) and is always built from fixed fragments by the caller; values go in `params`.
 */
export async function events(where: string, params: unknown[], limit: number, order: "desc" | "asc" = "desc", offset = 0): Promise<EventRow[]> {
  const rows = await query(
    `
    with e as (
      select * from audit_event e where ${where} order by e.id ${order} limit ${Math.min(limit, 500)} offset ${Math.max(0, offset)}
    )
    select e.id, e.at, e.subject_kind, e.subject_ref, e.from_state, e.to_state, e.decision_type, e.actor_kind, e.actor_id, e.detail,
           s.full_name as actor_name, d.name as district, e.district_code,
           st_x(p.point) as lng, st_y(p.point) as lat, p.link
    from e
    left join staff s on s.id = e.actor_id
    left join district d on d.code = e.district_code
    left join lateral (
      select case e.subject_kind
        when 'intake_case' then (select i.point from intake_case i where i.id = e.subject_id)
        when 'field_assignment' then (select coalesce(f.captured_point, i.point) from field_assignment f join intake_case i on i.id = f.intake_case_id where f.id = e.subject_id)
        when 'location_record' then (select v.point from location_record_version v where v.record_id = e.subject_id and v.recorded_to is null)
        when 'public_code_alias' then (select v.point from public_code_alias a join location_record_version v on v.record_id = a.record_id and v.recorded_to is null where a.id = e.subject_id)
        when 'correction_case' then (select v.point from correction_case c join location_record_version v on v.record_id = c.record_id and v.recorded_to is null where c.id = e.subject_id)
        when 'dispute_case' then (select v.point from dispute_case c join location_record_version v on v.record_id = c.record_id and v.recorded_to is null where c.id = e.subject_id)
      end as point,
      case e.subject_kind
        when 'intake_case' then '/requests/' || e.subject_ref
        when 'field_assignment' then (select '/requests/' || i.case_no from field_assignment f join intake_case i on i.id = f.intake_case_id where f.id = e.subject_id)
        when 'location_record' then '/addresses/' || e.subject_ref
        when 'public_code_alias' then '/addresses/' || e.subject_ref
        when 'correction_case' then (select '/addresses/' || a.code from correction_case c join public_code_alias a on a.record_id = c.record_id where c.id = e.subject_id order by a.id desc limit 1)
        when 'dispute_case' then (select '/addresses/' || a.code from dispute_case c join public_code_alias a on a.record_id = c.record_id where c.id = e.subject_id order by a.id desc limit 1)
        when 'publication_release' then '/releases/' || e.subject_ref
      end as link
    ) p on true
    order by e.id ${order}
  `,
    params,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    at: new Date(r.at).toISOString(),
    subjectKind: r.subject_kind,
    subjectRef: r.subject_ref,
    fromState: r.from_state,
    toState: r.to_state,
    decisionType: r.decision_type,
    actorKind: r.actor_kind,
    actorName: r.actor_name,
    actorId: r.actor_id,
    district: r.district,
    districtCode: r.district_code,
    lng: r.lng === null ? null : Number(r.lng),
    lat: r.lat === null ? null : Number(r.lat),
    href: r.link,
    detail: r.detail,
  }));
}
