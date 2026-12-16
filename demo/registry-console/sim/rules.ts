// Rates, durations and odds that drive the simulated pilot. History and live running use the same
// rules, so the past the console shows and the activity it streams agree with each other.

export const PILOT_START = new Date("2026-07-15T07:00:00Z");

const DAY_MS = 86_400_000;

/** Districts that take requests from a date: Malabo first, then Bioko and Bata, then everywhere. */
export const ROLLOUT: { from: Date; districts: string[] | "all" }[] = [
  { from: new Date("2026-07-15T00:00:00Z"), districts: ["BN-D-MALABO"] },
  { from: new Date("2026-09-01T00:00:00Z"), districts: ["BN-D-MALABO", "BN-D-BANEY", "BS-D-LUBA", "LI-D-BATA"] },
  { from: new Date("2026-10-15T00:00:00Z"), districts: "all" },
];

/** New requests a day: a ramp from the first Malabo weeks to the national campaign. */
const RAMP: [number, number][] = [
  [0, 30],
  [48, 70],
  [92, 380],
  [153, 620],
];
export function requestsPerDay(at: Date): number {
  const day = (at.getTime() - PILOT_START.getTime()) / DAY_MS;
  if (day <= RAMP[0][0]) return RAMP[0][1];
  for (let i = 1; i < RAMP.length; i++) {
    const [d1, r1] = RAMP[i];
    const [d0, r0] = RAMP[i - 1];
    if (day <= d1) return r0 + ((r1 - r0) * (day - d0)) / (d1 - d0);
  }
  return RAMP[RAMP.length - 1][1];
}

/** Busier in the Malabo day, never silent: the demonstration runs whenever someone watches. */
export function hourFactor(at: Date): number {
  const hour = (at.getUTCHours() + 1 + at.getUTCMinutes() / 60) % 24;
  return 0.55 + 0.9 * Math.exp(-((hour - 12.5) ** 2) / 18);
}

export const SOURCE_MIX: [string, number][] = [
  ["citizen-submitted", 0.55],
  ["unverified-field", 0.25],
  ["imported-provisional", 0.12],
  ["registry-authority", 0.08],
];

export const CAPTURE: Record<string, { method: string; jitter: number; accuracy: [number, number] }> = {
  "citizen-submitted": { method: "browser-gps", jitter: 5, accuracy: [4, 18] },
  "unverified-field": { method: "field-device-gps", jitter: 2.5, accuracy: [2, 7] },
  "imported-provisional": { method: "imported-geometry", jitter: 7, accuracy: [6, 25] },
  "registry-authority": { method: "manual-map-point", jitter: 1.5, accuracy: [1, 4] },
};

/** Chance a resident's request names a building that already has an address. */
export const DUPLICATE_ODDS = 0.06;
/** Chance a request is turned down at desk review (outside the territory, unreadable). */
export const DESK_REJECT_ODDS = 0.035;
/** Chance a request from the registry or an import goes straight to the register. */
export const DIRECT_PROMOTE_ODDS: Record<string, number> = { "registry-authority": 0.55, "imported-provisional": 0.3 };

/** Minutes, as [low, high]; a draw leans toward the low end. */
export const DELAY = {
  toDeskReview: [10, 420],
  deskDecision: [4, 75],
  duplicateDecision: [600, 2880],
  closeAfterDecision: [1, 15],
  fieldStart: [60, 1800],
  fieldCapture: [8, 55],
  evidenceUpload: [3, 160],
  evidenceDecision: [10, 1200],
  linkRecord: [1, 30],
  recapture: [120, 2400],
  correctionReview: [60, 2400],
  correctionEvidence: [1440, 5760],
  correctionApply: [10, 60],
  caseClose: [600, 4320],
  disputeReview: [120, 2880],
  disputeResolve: [1440, 7200],
  releaseRequest: [20, 60],
  releaseApprove: [45, 240],
  releasePublish: [5, 30],
} as const;

export const EVIDENCE_QUALITY: [string, number][] = [
  ["passed", 0.78],
  ["passed-with-warning", 0.12],
  ["failed", 0.1],
];
export const RECAPTURE_ODDS = 0.7;

/** Corrections a day for every 1,000 addresses on the register. */
export const CORRECTIONS_PER_1000_A_DAY = 0.8;
export const CORRECTION_TYPES: [string, number][] = [
  ["geometry", 0.45],
  ["label", 0.3],
  ["administrative-context", 0.1],
  ["duplicate", 0.1],
  ["classification", 0.05],
];
export const CORRECTION_SOURCES: [string, number][] = [
  ["citizen-submitted", 0.5],
  ["verified-field", 0.25],
  ["registry-authority", 0.15],
  ["gis-data-authority", 0.1],
];
export const DISPUTES_PER_DAY = 1.2;
export const DISPUTE_TYPES: [string, number][] = [
  ["geometry", 0.4],
  ["duplicate", 0.25],
  ["name", 0.25],
  ["authority", 0.1],
];

/** Hour (Malabo time) the daily public lookup release is cut. */
export const DAILY_CUT_HOUR = 6;
