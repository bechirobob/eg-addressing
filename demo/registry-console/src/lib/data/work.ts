import { one, query } from "@/lib/db";
import { events, type EventRow } from "./live";
import { countRows, paged } from "./paging";
import { likeEscape, TODAY, Where } from "./sql";

export const INTAKE_STATES = ["submitted", "under-review", "needs-field-check", "duplicate-review", "promoted-to-canonical", "rejected", "closed"] as const;
export const SOURCES = ["citizen-submitted", "unverified-field", "imported-provisional", "registry-authority"] as const;
export const CASE_STATES = ["submitted", "under-review", "needs-evidence", "approved", "rejected", "resolved", "closed"] as const;
/** Sources that open correction cases. Disputes record no source. */
export const CORRECTION_SOURCES = ["citizen-submitted", "verified-field", "registry-authority", "gis-data-authority"] as const;

export interface SourceCount {
  source: string;
  n: number;
}

/** Rows per source under a filter, for the key above a table. */
async function sourceCounts(sql: string, params: unknown[]): Promise<SourceCount[]> {
  const rows = await query(sql, params);
  return rows.map((r) => ({ source: r.source as string, n: Number(r.n) }));
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export interface RequestRow {
  caseNo: string;
  source: string;
  district: string;
  state: string;
  handler: string | null;
  submittedAt: string;
  closedAt: string | null;
}

type RequestFilters = { q: string | null; state: string | null; source: string | null; district: string | null; open: boolean };

function requestWhere(f: RequestFilters, withSource = true) {
  const w = new Where();
  if (f.q) w.add((p) => `i.case_no like ${p}`, `%${likeEscape(f.q.toUpperCase())}%`);
  if (f.state) w.add((p) => `i.intake_state = ${p}`, f.state);
  if (withSource && f.source) w.add((p) => `i.source_class = ${p}`, f.source);
  if (f.district) w.add((p) => `i.district_code = ${p}`, f.district);
  if (f.open) w.raw("i.closed_at is null");
  return w;
}

/** Requests per source under every filter except the source itself. */
export function requestSourceCounts(f: RequestFilters) {
  const w = requestWhere(f, false);
  return sourceCounts(`select i.source_class as source, count(*) as n from intake_case i where ${w} group by 1`, w.params);
}

export async function listRequests(f: RequestFilters, page: number, size: number) {
  const w = requestWhere(f);
  const from = `from intake_case i join district d on d.code = i.district_code left join staff s on s.id = i.handler_id where ${w}`;
  const n = w.params.length;
  const result = await paged({
    page,
    size,
    rows: (offset) =>
      query(
        `select i.case_no, i.source_class, d.name as district, i.intake_state, s.full_name as handler, i.submitted_at, i.closed_at
         ${from} order by i.submitted_at desc, i.id desc limit $${n + 1} offset $${n + 2}`,
        [...w.params, size, offset],
      ),
    count: () => countRows(from, w.params),
  });
  return {
    total: result.total,
    capped: result.capped,
    page: result.page,
    rows: result.rows.map(
      (r): RequestRow => ({
        caseNo: r.case_no,
        source: r.source_class,
        district: r.district,
        state: r.intake_state,
        handler: r.handler,
        submittedAt: iso(r.submitted_at)!,
        closedAt: iso(r.closed_at),
      }),
    ),
  };
}

export interface VisitRow {
  no: string;
  caseNo: string;
  agent: string;
  district: string;
  state: string;
  attempt: number;
  accuracy: number | null;
  quality: string | null;
  evidence: number;
  assignedAt: string;
  capturedAt: string | null;
  reviewedAt: string | null;
  reviewer: string | null;
  updatedAt: string;
}

const VISIT_SELECT = `
  select f.assignment_no, i.case_no, a.full_name as agent, d.name as district, f.assignment_state, f.attempt, f.accuracy_m, f.quality_result,
         (select count(*) from evidence_object o where o.owner_kind = 'field_assignment' and o.owner_id = f.id)::int as evidence,
         f.assigned_at, f.captured_at, f.reviewed_at, rv.full_name as reviewer, f.updated_at
  from field_assignment f
  join intake_case i on i.id = f.intake_case_id
  join district d on d.code = f.district_code
  join staff a on a.id = f.agent_id
  left join staff rv on rv.id = f.reviewer_id`;

function visit(r: Record<string, unknown>): VisitRow {
  return {
    no: r.assignment_no as string,
    caseNo: r.case_no as string,
    agent: r.agent as string,
    district: r.district as string,
    state: r.assignment_state as string,
    attempt: r.attempt as number,
    accuracy: r.accuracy_m === null ? null : Number(r.accuracy_m),
    quality: r.quality_result as string | null,
    evidence: r.evidence as number,
    assignedAt: iso(r.assigned_at)!,
    capturedAt: iso(r.captured_at),
    reviewedAt: iso(r.reviewed_at),
    reviewer: r.reviewer as string | null,
    updatedAt: iso(r.updated_at)!,
  };
}

/** How many events a detail page previews before pointing at the paged activity log. */
export const HISTORY_PREVIEW = 8;

/** Audit-event filter (alias e) for one request and its field visits; `id` is the placeholder holding the request id. */
export const requestSubjects = (id: string) => `(e.subject_kind, e.subject_id) in (
         select 'intake_case', ${id}::bigint
         union all select 'field_assignment', id from field_assignment where intake_case_id = ${id}
       )`;

/** The request id behind a case number. */
export async function requestIdByNumber(caseNo: string): Promise<number | null> {
  const row = await one<{ id: number }>(`select id from intake_case where case_no = $1`, [caseNo]);
  return row ? Number(row.id) : null;
}

export interface RequestDetail {
  id: number;
  caseNo: string;
  source: string;
  state: string;
  district: string;
  province: string;
  lng: number;
  lat: number;
  captureMethod: string;
  accuracy: number | null;
  handler: string | null;
  submittedAt: string;
  closedAt: string | null;
  recordCode: string | null;
  footprint: GeoJSON.Geometry | null;
}

export async function requestByNumber(caseNo: string) {
  const r = await one(
    `select i.id, i.case_no, i.source_class, i.intake_state, d.name as district, p.name as province,
            st_x(i.point) as lng, st_y(i.point) as lat, i.capture_method, i.accuracy_m, s.full_name as handler,
            i.submitted_at, i.closed_at, st_asgeojson(b.footprint, 7) as footprint,
            (select a.code from public_code_alias a where a.record_id = i.record_id order by (a.code_state in ('active-public', 'reserved-internal')) desc, a.id desc limit 1) as code
     from intake_case i
     join district d on d.code = i.district_code
     join province p on p.code = d.province_code
     left join staff s on s.id = i.handler_id
     left join building b on b.id = i.building_id
     where i.case_no = $1`,
    [caseNo],
  );
  if (!r) return null;
  const [visits, history, historyTotal] = await Promise.all([
    query(`${VISIT_SELECT} where f.intake_case_id = $1 order by f.attempt desc`, [r.id]),
    events(requestSubjects("$1"), [r.id], HISTORY_PREVIEW, "desc"),
    one<{ n: number }>(`select count(*)::int as n from audit_event e where ${requestSubjects("$1")}`, [r.id]),
  ]);
  const captured = await query<{ lng: number; lat: number; no: string }>(
    `select st_x(captured_point) as lng, st_y(captured_point) as lat, assignment_no as no from field_assignment where intake_case_id = $1 and captured_point is not null`,
    [r.id],
  );
  const detail: RequestDetail = {
    id: Number(r.id),
    caseNo: r.case_no,
    source: r.source_class,
    state: r.intake_state,
    district: r.district,
    province: r.province,
    lng: Number(r.lng),
    lat: Number(r.lat),
    captureMethod: r.capture_method,
    accuracy: r.accuracy_m === null ? null : Number(r.accuracy_m),
    handler: r.handler,
    submittedAt: iso(r.submitted_at)!,
    closedAt: iso(r.closed_at),
    recordCode: r.code,
    footprint: r.footprint ? JSON.parse(r.footprint) : null,
  };
  return { detail, visits: visits.map(visit), history: history as EventRow[], historyTotal: historyTotal?.n ?? history.length, captured: captured.map((c) => ({ lng: Number(c.lng), lat: Number(c.lat), no: c.no })) };
}

/** How many rows a summary page previews before pointing at the paged list. */
export const PREVIEW_ROWS = 8;

export const FIELD_STATES = ["assigned", "in-progress", "field-captured", "evidence-under-review", "evidence-approved", "linked-to-canonical", "needs-recapture", "evidence-rejected", "cancelled"] as const;
export const VISIT_VIEWS = ["latest", "waiting", "decided"] as const;
const WAITING_STATES = `('field-captured', 'evidence-under-review')`;

/** Field visits, paged. `view` picks the list: latest changes, waiting for review (oldest first) or decided (newest first). */
export async function listVisits(f: { view: (typeof VISIT_VIEWS)[number]; state: string | null; district: string | null }, page: number, size: number) {
  const w = new Where();
  if (f.view === "waiting") w.raw(`f.assignment_state in ${WAITING_STATES}`);
  if (f.view === "decided") w.raw("f.reviewed_at is not null");
  if (f.state) w.add((p) => `f.assignment_state = ${p}`, f.state);
  if (f.district) w.add((p) => `f.district_code = ${p}`, f.district);
  const order = f.view === "waiting" ? "f.captured_at asc, f.id asc" : f.view === "decided" ? "f.reviewed_at desc, f.id desc" : "f.updated_at desc, f.id desc";
  const n = w.params.length;
  const result = await paged({
    page,
    size,
    rows: (offset) => query(`${VISIT_SELECT} where ${w} order by ${order} limit $${n + 1} offset $${n + 2}`, [...w.params, size, offset]),
    count: () => countRows(`from field_assignment f where ${w}`, w.params),
  });
  return { total: result.total, capped: result.capped, page: result.page, rows: result.rows.map(visit) };
}

/** The field page: today's figures, one page of agents and a short preview of the latest visits. */
export async function fieldToday(agentsPage: number, agentsSize: number) {
  const [figures, hours, agentPage, latest, latestTotal] = await Promise.all([
    one<{ assigned: number; on_site: number; review: number; captured: number; recapture: number; yesterday: number; hour: number; elapsed: number }>(`
      select count(*) filter (where assignment_state = 'assigned')::int as assigned,
             count(*) filter (where assignment_state = 'in-progress')::int as on_site,
             count(*) filter (where assignment_state in ${WAITING_STATES})::int as review,
             count(*) filter (where captured_at >= ${TODAY})::int as captured,
             count(*) filter (where assignment_state = 'needs-recapture')::int as recapture,
             count(*) filter (where captured_at >= ${TODAY} - interval '1 day' and captured_at < now() - interval '1 day')::int as yesterday,
             extract(hour from now() at time zone 'Africa/Malabo')::int as hour,
             (extract(epoch from now() - ${TODAY}) / 3600)::float8 as elapsed
      from field_assignment
      where assignment_state in ('assigned', 'in-progress', 'needs-recapture', 'field-captured', 'evidence-under-review') or captured_at >= ${TODAY} - interval '1 day'`),
    query<{ hour: number; n: number }>(`
      select extract(hour from captured_at at time zone 'Africa/Malabo')::int as hour, count(*)::int as n
      from field_assignment where captured_at >= ${TODAY} group by 1`),
    paged({
      page: agentsPage,
      size: agentsSize,
      rows: (offset) =>
        query(
          `select s.id, s.full_name, d.name as district,
                  count(*) filter (where f.assignment_state in ('assigned', 'in-progress', 'needs-recapture'))::int as open,
                  count(*) filter (where f.captured_at >= ${TODAY})::int as today,
                  count(*) filter (where f.reviewed_at >= now() - interval '30 days' and f.quality_result in ('passed', 'passed-with-warning'))::int as passed,
                  count(*) filter (where f.reviewed_at >= now() - interval '30 days' and f.quality_result is not null)::int as reviewed,
                  max(f.captured_at) as last
           from staff s
           left join district d on d.code = s.district_code
           left join field_assignment f on f.agent_id = s.id
           where s.team = 'field-operations' and s.active
           group by s.id, s.full_name, d.name
           order by open desc, today desc, s.full_name, s.id
           limit $1 offset $2`,
          [agentsSize, offset],
        ),
      count: () => countRows(`from staff s where s.team = 'field-operations' and s.active`, []),
    }),
    query(`${VISIT_SELECT} order by f.updated_at desc, f.id desc limit ${PREVIEW_ROWS}`),
    countRows(`from field_assignment f`, []),
  ]);
  return {
    figures: {
      assigned: figures?.assigned ?? 0,
      onSite: figures?.on_site ?? 0,
      review: figures?.review ?? 0,
      captured: figures?.captured ?? 0,
      recapture: figures?.recapture ?? 0,
      yesterday: figures?.yesterday ?? 0,
    },
    /** Visits captured in each Malabo hour of today, midnight first, and the hour now under way. */
    hours: Array.from({ length: 24 }, (_, h) => hours.find((r) => r.hour === h)?.n ?? 0),
    hourNow: figures?.hour ?? 0,
    elapsedHours: Number(figures?.elapsed ?? 0),
    agentsTotal: agentPage.total,
    agentsPage: agentPage.page,
    agentsCapped: agentPage.capped,
    agents: agentPage.rows.map((a) => ({
      id: Number(a.id),
      name: a.full_name as string,
      district: (a.district as string | null) ?? "–",
      open: a.open as number,
      today: a.today as number,
      passRate: a.reviewed ? (a.passed as number) / (a.reviewed as number) : null,
      last: iso(a.last),
    })),
    latest: latest.map(visit),
    latestTotal: latestTotal.n,
    latestCapped: latestTotal.capped,
  };
}

/** The review page: figures plus a short preview of the queue and of recent decisions. */
export async function reviewQueue() {
  const [figures, waiting, decided, decidedTotal] = await Promise.all([
    one<{ waiting: number; oldest: number | null; passed: number; warned: number; back: number; h6: number; h12: number; h24: number; older: number }>(`
      with q as (select now() - captured_at as age from field_assignment where assignment_state in ${WAITING_STATES})
      select (select count(*) from q)::int as waiting,
             (select extract(epoch from max(age)) / 3600 from q) as oldest,
             (select count(*) from q where age < interval '6 hours')::int as h6,
             (select count(*) from q where age >= interval '6 hours' and age < interval '12 hours')::int as h12,
             (select count(*) from q where age >= interval '12 hours' and age < interval '24 hours')::int as h24,
             (select count(*) from q where age >= interval '24 hours' or age is null)::int as older,
             (select count(*) from field_assignment where reviewed_at >= now() - interval '7 days' and quality_result = 'passed')::int as passed,
             (select count(*) from field_assignment where reviewed_at >= now() - interval '7 days' and quality_result = 'passed-with-warning')::int as warned,
             (select count(*) from field_assignment where reviewed_at >= now() - interval '7 days' and quality_result = 'failed')::int as back`),
    query(`${VISIT_SELECT} where f.assignment_state in ${WAITING_STATES} order by f.captured_at asc, f.id asc limit ${PREVIEW_ROWS}`),
    query(`${VISIT_SELECT} where f.reviewed_at is not null order by f.reviewed_at desc, f.id desc limit ${PREVIEW_ROWS}`),
    countRows(`from field_assignment f where f.reviewed_at is not null`, []),
  ]);
  return {
    figures: {
      waiting: figures?.waiting ?? 0,
      oldestHours: figures?.oldest === null || figures?.oldest === undefined ? null : Number(figures.oldest),
      passed: figures?.passed ?? 0,
      warned: figures?.warned ?? 0,
      back: figures?.back ?? 0,
    },
    /** The queue by how long each visit has waited since capture. */
    ages: { h6: figures?.h6 ?? 0, h12: figures?.h12 ?? 0, h24: figures?.h24 ?? 0, older: figures?.older ?? 0 },
    waiting: waiting.map(visit),
    decided: decided.map(visit),
    decidedTotal: decidedTotal.n,
    decidedCapped: decidedTotal.capped,
  };
}

export interface CaseListRow {
  caseNo: string;
  code: string | null;
  type: string;
  source: string | null;
  state: string;
  handler: string | null;
  openedAt: string;
  closedAt: string | null;
}

/** Open cases of one kind, for the tab counts. */
export function openCaseCount(kind: "correction" | "dispute") {
  return countRows(`from ${kind === "correction" ? "correction_case" : "dispute_case"} c where c.closed_at is null`, []);
}

type CaseFilters = { state: string | null; open: boolean | null; q: string | null; source: string | null };

function caseWhere(kind: "correction" | "dispute", f: CaseFilters, withSource = true) {
  const w = new Where();
  if (f.state) w.add((p) => `c.case_state = ${p}`, f.state);
  if (f.open === true) w.raw("c.closed_at is null");
  if (f.open === false) w.raw("c.closed_at is not null");
  if (f.q) w.add((p) => `(c.case_no like ${p} or exists (select 1 from public_code_alias x where x.record_id = c.record_id and x.code like ${p}))`, `%${likeEscape(f.q.toUpperCase())}%`);
  if (withSource && kind === "correction" && f.source) w.add((p) => `c.source_class = ${p}`, f.source);
  return w;
}

/** Correction cases per source under every filter except the source itself. */
export function correctionSourceCounts(f: CaseFilters) {
  const w = caseWhere("correction", f, false);
  return sourceCounts(`select c.source_class as source, count(*) as n from correction_case c where ${w} group by 1`, w.params);
}

export async function listCases(kind: "correction" | "dispute", f: CaseFilters, page: number, size: number) {
  const table = kind === "correction" ? "correction_case" : "dispute_case";
  const typeCol = kind === "correction" ? "correction_type" : "dispute_type";
  const sourceCol = kind === "correction" ? "c.source_class" : "null";
  const w = caseWhere(kind, f);
  const from = `from ${table} c left join staff s on s.id = c.handler_id where ${w}`;
  const n = w.params.length;
  const result = await paged({
    page,
    size,
    rows: (offset) =>
      query(
        `select c.case_no, c.${typeCol} as type, ${sourceCol} as source, c.case_state, s.full_name as handler, c.submitted_at, c.closed_at,
                (select a.code from public_code_alias a where a.record_id = c.record_id order by (a.code_state in ('active-public', 'reserved-internal')) desc, a.id desc limit 1) as code
         ${from} order by c.submitted_at desc, c.id desc limit $${n + 1} offset $${n + 2}`,
        [...w.params, size, offset],
      ),
    count: () => countRows(from, w.params),
  });
  return {
    total: result.total,
    capped: result.capped,
    page: result.page,
    rows: result.rows.map(
      (r): CaseListRow => ({
        caseNo: r.case_no,
        code: r.code,
        type: r.type,
        source: r.source,
        state: r.case_state,
        handler: r.handler,
        openedAt: iso(r.submitted_at)!,
        closedAt: iso(r.closed_at),
      }),
    ),
  };
}
