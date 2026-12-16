import { one } from "@/lib/db";
import { clampPage, COUNT_CAP } from "@/lib/paging";

export interface Counted {
  n: number;
  capped: boolean;
}

/** Counts the rows of a `from ... where ...` fragment, stopping at the cap so a huge table stays cheap. */
export async function countRows(from: string, params: unknown[], cap = COUNT_CAP): Promise<Counted> {
  const row = await one<{ n: number }>(`select count(*)::int as n from (select 1 ${from} limit ${Math.trunc(cap) + 1}) c`, params);
  const n = row?.n ?? 0;
  return n > cap ? { n: cap, capped: true } : { n, capped: false };
}

/**
 * One page of a list. Rows and count run side by side; a page past the end is re-read as the
 * last page, so a stale link never shows an empty table.
 */
export async function paged<T>(opts: { page: number; size: number; rows: (offset: number) => Promise<T[]>; count: () => Promise<Counted> }) {
  const { page, size } = opts;
  const [first, total] = await Promise.all([opts.rows((page - 1) * size), opts.count()]);
  const last = clampPage(page, total.n, size);
  const rows = last === page ? first : await opts.rows((last - 1) * size);
  return { rows, total: total.n, capped: total.capped, page: last };
}
