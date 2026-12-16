// Shared SQL fragments. All are constants; nothing user-supplied is ever interpolated.

/** Start of today in Malabo (West Africa Time, UTC+1, no daylight saving). */
export const TODAY = `(date_trunc('day', now() at time zone 'Africa/Malabo') at time zone 'Africa/Malabo')`;

export const PAGE_SIZE = 50;

/** Page number from a search param: a positive integer, 1 when missing or invalid. */
export function pageParam(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 1;
}

/** A search param as one trimmed string, or null; capped so a long value cannot reach the database. */
export function textParam(value: string | string[] | undefined, max = 60): string | null {
  const s = (Array.isArray(value) ? value[0] : value)?.trim();
  return s ? s.slice(0, max) : null;
}

/** A search param restricted to a fixed list of allowed values. */
export function oneOf<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | null {
  const s = Array.isArray(value) ? value[0] : value;
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : null;
}

/** Collects where-clause fragments and their parameters, numbering placeholders in order. */
export class Where {
  readonly parts: string[] = [];
  readonly params: unknown[] = [];

  add(fragment: (placeholder: string) => string, value: unknown) {
    this.params.push(value);
    this.parts.push(fragment(`$${this.params.length}`));
    return this;
  }

  raw(fragment: string) {
    this.parts.push(fragment);
    return this;
  }

  toString() {
    return this.parts.length ? this.parts.join(" and ") : "true";
  }
}

/** Escapes LIKE wildcards in user text. */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Search params as single strings, for links that keep the current filters. */
export function flatParams(sp: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}
