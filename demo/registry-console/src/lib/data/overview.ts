import { one, query } from "@/lib/db";

export interface DailyPoint {
  day: string;
  issued: number;
}

export async function dailyIssued(days = 60): Promise<{ points: DailyPoint[]; received: number }> {
  const points = await query<{ day: string; issued: number }>(
    `with span as (
       select generate_series(
         (now() at time zone 'Africa/Malabo')::date - ($1::int - 1),
         (now() at time zone 'Africa/Malabo')::date,
         interval '1 day')::date as day
     )
     select to_char(s.day, 'YYYY-MM-DD') as day, count(r.id)::int as issued
     from span s
     left join location_record r on (r.created_at at time zone 'Africa/Malabo')::date = s.day
     group by s.day order by s.day`,
    [days],
  );
  const received = await one<{ n: number }>(
    `select count(*)::int as n from intake_case where submitted_at >= now() - make_interval(days => $1::int)`,
    [days],
  );
  return { points, received: received?.n ?? 0 };
}

export type QueueKey = "desk" | "duplicates" | "visits" | "evidence" | "release" | "corrections" | "signage";

export interface QueueRow {
  key: QueueKey;
  open: number;
  oldestHours: number | null;
  medianHours: number | null;
  href: string;
}

export async function queues(): Promise<QueueRow[]> {
  const rows = await query<{ key: QueueKey; open: number; oldest: number | null; median: number | null }>(`
    with waits (key, since) as (
      select 'desk', submitted_at from intake_case where intake_state in ('submitted', 'under-review')
      union all select 'duplicates', updated_at from intake_case where intake_state = 'duplicate-review'
      union all select 'visits', assigned_at from field_assignment where assignment_state in ('assigned', 'in-progress', 'needs-recapture')
      union all select 'evidence', captured_at from field_assignment where assignment_state in ('field-captured', 'evidence-under-review', 'evidence-approved')
      union all select 'release', issued_at from public_code_alias where code_state = 'reserved-internal'
      union all select 'corrections', submitted_at from correction_case where case_state <> 'closed'
      union all select 'signage', cut_at from publication_release where projection_type = 'signage-export' and release_state = 'approval-requested'
    )
    select key, count(*)::int as open,
           extract(epoch from now() - min(since)) / 3600 as oldest,
           extract(epoch from percentile_cont(0.5) within group (order by now() - since)) / 3600 as median
    from waits group by key`);
  const by = new Map(rows.map((r) => [r.key, r]));
  const order: [QueueKey, string][] = [
    ["desk", "/requests?state=under-review"],
    ["duplicates", "/requests?state=duplicate-review"],
    ["visits", "/field"],
    ["evidence", "/review"],
    ["release", "/addresses?codeState=reserved-internal"],
    ["corrections", "/corrections"],
    ["signage", "/releases?type=signage-export"],
  ];
  return order.map(([key, href]) => {
    const r = by.get(key);
    return { key, open: r?.open ?? 0, oldestHours: r?.oldest === null || r?.oldest === undefined ? null : Number(r.oldest), medianHours: r?.median === null || r?.median === undefined ? null : Number(r.median), href };
  });
}

export interface ProvinceCoverage {
  code: string;
  name: string;
  region: string;
  addresses: number;
  buildings: number;
}

export async function provinceCoverage(): Promise<ProvinceCoverage[]> {
  return query<ProvinceCoverage>(`
    select p.code, p.name, p.region,
           coalesce(a.n, 0)::int as addresses,
           coalesce(b.n, 0)::int as buildings
    from province p
    left join (
      select d.province_code, count(*) as n
      from location_record r join district d on d.code = r.district_code
      where r.lifecycle_state in ('active', 'disputed') group by d.province_code
    ) a on a.province_code = p.code
    left join (select province_code, count(*) as n from building where eligible group by province_code) b on b.province_code = p.code
    order by p.sort_order`);
}

export async function medianDaysToAddress(): Promise<number | null> {
  const row = await one<{ days: number | null }>(`
    select extract(epoch from percentile_cont(0.5) within group (order by r.created_at - i.submitted_at)) / 86400 as days
    from intake_case i join location_record r on r.id = i.record_id
    where r.created_at >= now() - interval '30 days'`);
  return row?.days === null || row?.days === undefined ? null : Number(row.days);
}
