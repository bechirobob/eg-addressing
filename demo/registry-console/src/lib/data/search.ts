import { query } from "@/lib/db";
import { likeEscape } from "./sql";

export interface SearchRow {
  kind: "address" | "request" | "release" | "place";
  label: string;
  detail: string | null;
  code: string | null;
  href: string;
}

/** "bicnza6847", "BI CNZA 68" and "cnza-68" all become a code prefix with dashes in place. */
function codePrefix(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^(AN|BI|RM)?([A-Z]{0,4})(\d{0,4})$/.exec(s);
  if (!m || s.length < 2) return null;
  const [, region, letters, digits] = m;
  if (!region) return letters.length >= 2 ? `%-${letters}${letters.length === 4 && digits ? `-${digits}` : ""}` : null;
  let out = region;
  if (letters) out += `-${letters}`;
  if (letters.length === 4 && digits) out += `-${digits}`;
  return out;
}

export async function search(term: string): Promise<SearchRow[]> {
  const q = term.trim().slice(0, 60);
  if (q.length < 2) return [];
  const rows: SearchRow[] = [];
  const prefix = codePrefix(q);
  if (prefix) {
    const found = await query<{ code: string; label: string; district: string }>(
      `select a.code, v.label, d.name as district
       from public_code_alias a
       join location_record_version v on v.record_id = a.record_id and v.recorded_to is null
       join location_record r on r.id = a.record_id
       join district d on d.code = r.district_code
       where a.code_state in ('active-public', 'reserved-internal') and a.code like $1
       order by a.code limit 6`,
      [`${prefix.startsWith("%") ? prefix : likeEscape(prefix)}%`],
    );
    for (const f of found) rows.push({ kind: "address", label: f.label, detail: f.district, code: f.code, href: `/addresses/${f.code}` });
  }
  const upper = q.toUpperCase();
  if (/^(REQ|FV)?[-\s]?\d|^REQ/.test(upper)) {
    const digits = upper.replace(/\D/g, "");
    const found = await query<{ case_no: string; intake_state: string; district: string }>(
      `select i.case_no, i.intake_state, d.name as district from intake_case i join district d on d.code = i.district_code
       where i.case_no like $1 order by i.id desc limit 5`,
      [upper.startsWith("REQ-") ? `${likeEscape(upper)}%` : `%${likeEscape(digits)}`],
    );
    for (const f of found) rows.push({ kind: "request", label: f.case_no, detail: f.district, code: null, href: `/requests/${f.case_no}` });
  }
  if (/^(PL|ST|SG)/.test(upper)) {
    const found = await query<{ release_no: string; projection_type: string }>(
      `select release_no, projection_type from publication_release where release_no like $1 order by id desc limit 4`,
      [`${likeEscape(upper)}%`],
    );
    for (const f of found) rows.push({ kind: "release", label: f.release_no, detail: null, code: null, href: `/releases/${f.release_no}` });
  }
  const places = await query<{ code: string; name: string; province: string }>(
    `select d.code, d.name, p.name as province from district d join province p on p.code = d.province_code
     where lower(unaccent(d.name)) like lower(unaccent($1)) or lower(unaccent(p.name)) like lower(unaccent($1)) order by d.name limit 4`,
    [`%${likeEscape(q)}%`],
  ).catch(() => [] as { code: string; name: string; province: string }[]);
  for (const p of places) rows.push({ kind: "place", label: p.name, detail: p.province, code: null, href: `/addresses?district=${p.code}` });
  if (!prefix && q.length >= 3) {
    const streets = await query<{ code: string; label: string; district: string }>(
      `select a.code, v.label, d.name as district
       from location_record_version v
       join public_code_alias a on a.record_id = v.record_id and a.code_state in ('active-public', 'reserved-internal')
       join location_record r on r.id = v.record_id
       join district d on d.code = r.district_code
       where v.recorded_to is null and v.label ilike $1 limit 5`,
      [`%${likeEscape(q)}%`],
    );
    for (const f of streets) rows.push({ kind: "address", label: f.label, detail: f.district, code: f.code, href: `/addresses/${f.code}` });
  }
  return rows.slice(0, 14);
}
