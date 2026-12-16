// Pace, trend and projected arrival for the overview board. Pure functions, so the server's
// first paint and the client's refreshes rank the provinces the same way.

export interface PaceInput {
  buildings: number;
  addresses: number;
  last7: number;
  prev7: number;
  last14: number;
}

/** The board's status words. A display label derived from pace, not a registry state. */
export const PACE_STATUSES = ["complete", "accelerating", "steady", "slowing", "stalled"] as const;
export type PaceStatus = (typeof PACE_STATUSES)[number];

const DAY_MS = 86_400_000;
/** Change in weekly pace that counts as speeding up or slowing down. */
const TREND_BAND = 0.1;
/** Coverage at which a province counts as done: the last buildings are often not addressable. */
const DONE = 0.98;

export function coverage(p: PaceInput): number {
  return p.buildings ? Math.min(1, p.addresses / p.buildings) : 0;
}

/** Records added per day, averaged over the last fourteen days. */
export function pacePerDay(p: PaceInput): number {
  return p.last14 / 14;
}

/** This week's additions against last week's, as a fraction: 0.08 means 8% more. */
export function weeklyTrend(p: PaceInput): number | null {
  return p.prev7 ? p.last7 / p.prev7 - 1 : null;
}

export function paceStatus(p: PaceInput): PaceStatus {
  if (coverage(p) >= DONE) return "complete";
  if (pacePerDay(p) <= 0) return "stalled";
  const trend = weeklyTrend(p);
  if (trend === null) return "steady";
  if (trend >= TREND_BAND) return "accelerating";
  if (trend <= -TREND_BAND) return "slowing";
  return "steady";
}

/** When the remaining buildings would all be addressed at the current pace, or null if never. */
export function projectedArrival(p: PaceInput, now: Date): Date | null {
  const remaining = Math.max(0, Math.ceil(p.buildings * DONE) - p.addresses);
  if (remaining === 0) return now;
  const pace = pacePerDay(p);
  if (pace <= 0) return null;
  return new Date(now.getTime() + (remaining / pace) * DAY_MS);
}

export function sumPace<T extends PaceInput>(rows: T[]): PaceInput {
  return rows.reduce<PaceInput>(
    (a, r) => ({
      buildings: a.buildings + r.buildings,
      addresses: a.addresses + r.addresses,
      last7: a.last7 + r.last7,
      prev7: a.prev7 + r.prev7,
      last14: a.last14 + r.last14,
    }),
    { buildings: 0, addresses: 0, last7: 0, prev7: 0, last14: 0 },
  );
}

/** Provinces in board order: soonest arrival first, finished ones at the top, stalled at the end. */
export function boardOrder<T extends PaceInput & { code: string }>(rows: T[], now: Date): T[] {
  const key = (r: T) => {
    const at = projectedArrival(r, now);
    return at ? at.getTime() : Number.POSITIVE_INFINITY;
  };
  return [...rows].sort((a, b) => key(a) - key(b) || a.code.localeCompare(b.code));
}
