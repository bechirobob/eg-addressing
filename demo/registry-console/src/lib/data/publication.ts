import { one, query } from "@/lib/db";
import { countRows, paged } from "./paging";
import { Where } from "./sql";

export const RELEASE_TYPES = ["public-lookup", "statistics", "signage-export"] as const;
export const RELEASE_STATES = ["draft", "approval-requested", "approved", "published", "suspended", "withdrawn"] as const;

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export interface ReleaseRow {
  no: string;
  type: string;
  state: string;
  items: number;
  cutAt: string;
  requestedAt: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  approvedBy: string | null;
  manifest: string | null;
}

const RELEASE_SELECT = `
  select r.id, r.release_no, r.projection_type, r.release_state, r.item_count, r.cut_at, r.requested_at, r.approved_at, r.published_at,
         r.manifest_sha256, s.full_name as approved_by
  from publication_release r left join staff s on s.id = r.approved_by`;

function release(r: Record<string, unknown>): ReleaseRow {
  return {
    no: r.release_no as string,
    type: r.projection_type as string,
    state: r.release_state as string,
    items: Number(r.item_count ?? 0),
    cutAt: iso(r.cut_at)!,
    requestedAt: iso(r.requested_at),
    approvedAt: iso(r.approved_at),
    publishedAt: iso(r.published_at),
    approvedBy: r.approved_by as string | null,
    manifest: r.manifest_sha256 as string | null,
  };
}

export async function listReleases(f: { type: string | null; state: string | null }, page: number, size: number) {
  const w = new Where();
  if (f.type) w.add((p) => `r.projection_type = ${p}`, f.type);
  if (f.state) w.add((p) => `r.release_state = ${p}`, f.state);
  const n = w.params.length;
  const result = await paged({
    page,
    size,
    rows: (offset) => query(`${RELEASE_SELECT} where ${w} order by r.cut_at desc, r.id desc limit $${n + 1} offset $${n + 2}`, [...w.params, size, offset]),
    count: () => countRows(`from publication_release r where ${w}`, w.params),
  });
  return { total: result.total, capped: result.capped, page: result.page, rows: result.rows.map(release) };
}

export interface ReleaseItem {
  code: string | null;
  label: string;
  district: string;
  version: number;
  projection: string;
}

export async function releaseByNumber(no: string, page: number, size: number) {
  const r = await one(`${RELEASE_SELECT} where r.release_no = $1`, [no]);
  if (!r) return null;
  const result = await paged({
    page,
    size,
    rows: (offset) =>
      query(
        `select a.code, v.label, d.name as district, v.version_no, i.projection_state
         from publication_release_item i
         join location_record_version v on v.id = i.record_version_id
         join location_record rec on rec.id = v.record_id
         join district d on d.code = rec.district_code
         left join public_code_alias a on a.id = i.code_alias_id
         where i.release_id = $1
         order by a.code nulls last, i.record_version_id limit $2 offset $3`,
        [r.id, size, offset],
      ),
    count: () => countRows(`from publication_release_item i where i.release_id = $1`, [r.id]),
  });
  return {
    release: release(r),
    total: result.total,
    capped: result.capped,
    page: result.page,
    items: result.rows.map((i): ReleaseItem => ({ code: i.code, label: i.label, district: i.district, version: i.version_no, projection: i.projection_state })),
  };
}
