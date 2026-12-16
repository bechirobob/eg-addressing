import { one, query } from "@/lib/db";
import { heartbeat } from "./live";

const TABLES = [
  "location_record",
  "location_record_version",
  "public_code_alias",
  "intake_case",
  "field_assignment",
  "evidence_object",
  "correction_case",
  "dispute_case",
  "publication_release",
  "publication_release_item",
  "audit_event",
  "staff",
  "building",
  "road",
  "locality",
  "landmark",
  "province",
  "district",
  "municipality",
] as const;

export async function systemStatus() {
  const [versions, size, tables, clock, rate, reference] = await Promise.all([
    one<{ pg: string; postgis: string }>(`select current_setting('server_version') as pg, postgis_lib_version() as postgis`),
    one<{ bytes: number; events: number }>(`select pg_database_size(current_database())::bigint as bytes, (select count(*) from audit_event)::int as events`),
    query<{ name: string; rows: number; bytes: number }>(
      `select c.relname as name, c.reltuples::bigint as rows, pg_total_relation_size(c.oid)::bigint as bytes
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and c.relname = any($1)`,
      [TABLES as unknown as string[]],
    ),
    heartbeat(),
    one<{ n: number }>(`select count(*)::int as n from audit_event where at >= now() - interval '10 minutes'`),
    one<{ package_id: string; package_version: string; source: string; loaded_at: string }>(`select package_id, package_version, source, loaded_at from reference_package order by loaded_at desc limit 1`),
  ]);
  // Planner estimates are fine for large tables; small ones are counted exactly so they never read 0 or -1.
  const exact = await Promise.all(
    tables.filter((t) => Number(t.rows) < 50_000).map(async (t) => [t.name, (await one<{ n: number }>(`select count(*)::int as n from ${t.name}`))?.n ?? 0] as const),
  );
  const exactBy = new Map(exact);
  return {
    pg: versions?.pg ?? "",
    postgis: versions?.postgis ?? "",
    bytes: Number(size?.bytes ?? 0),
    events: size?.events ?? 0,
    perMinute: (rate?.n ?? 0) / 10,
    heartbeat: clock.heartbeat,
    serverNow: clock.now,
    liveSince: clock.liveSince,
    pilotStart: clock.pilotStart,
    reference: reference ? { id: reference.package_id, version: reference.package_version } : null,
    tables: TABLES.map((name) => {
      const row = tables.find((t) => t.name === name);
      return { name, rows: exactBy.get(name) ?? Math.max(0, Number(row?.rows ?? 0)), bytes: Number(row?.bytes ?? 0) };
    }),
  };
}

export interface PlaceRow {
  code: string;
  name: string;
  province: string;
  provinceName: string;
  addresses: number;
  buildings: number;
  open: number;
  agents: number;
  last7: number;
}

export async function placeCoverage(): Promise<PlaceRow[]> {
  return query<PlaceRow>(`
    select d.code, d.name, p.code as province, p.name as "provinceName",
           coalesce(a.n, 0)::int as addresses, coalesce(b.n, 0)::int as buildings,
           coalesce(o.n, 0)::int as open, coalesce(s.n, 0)::int as agents, coalesce(w.n, 0)::int as last7
    from district d
    join province p on p.code = d.province_code
    left join (select district_code, count(*) as n from location_record where lifecycle_state in ('active', 'disputed') group by 1) a on a.district_code = d.code
    left join (select district_code, count(*) as n from building where eligible group by 1) b on b.district_code = d.code
    left join (select district_code, count(*) as n from intake_case where closed_at is null group by 1) o on o.district_code = d.code
    left join (select district_code, count(*) as n from staff where team = 'field-operations' and active group by 1) s on s.district_code = d.code
    left join (select district_code, count(*) as n from location_record where created_at >= now() - interval '7 days' group by 1) w on w.district_code = d.code
    order by p.sort_order, d.name`);
}
