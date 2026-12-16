import type { Dict } from "@/i18n/en";

/** A plain sentence for an audit event: what happened, in the reader's language. */
export function eventTitle(t: Dict, e: { subjectKind: string; fromState: string | null; toState: string }): string {
  if (e.subjectKind === "location_record") {
    const r = t.events.location_record;
    if (e.toState === "disputed") return r.disputed;
    if (e.toState === "retired") return r.retired;
    if (e.fromState === "disputed") return r.restored;
    if (e.fromState === "active") return r.corrected;
    return r.issued;
  }
  const table = (t.events as unknown as Record<string, Record<string, string>>)[e.subjectKind];
  return table?.[e.toState] ?? e.toState;
}

/** The stage of an address's path an event belongs to, which decides its colour everywhere. */
export type EventStage = "trouble" | "register" | "evidence" | "field" | "request" | "other";

const TROUBLE = ["rejected", "evidence-rejected", "needs-recapture", "disputed", "needs-evidence", "duplicate-review"];
const REGISTERED = ["promoted-to-canonical", "linked-to-canonical", "evidence-approved", "published"];

export function eventStage(e: { subjectKind: string; toState: string }): EventStage {
  if (TROUBLE.includes(e.toState)) return "trouble";
  if (e.subjectKind === "location_record" || e.subjectKind === "public_code_alias" || REGISTERED.includes(e.toState)) return "register";
  if (e.subjectKind === "field_assignment") return e.toState === "evidence-under-review" ? "evidence" : "field";
  if (e.subjectKind === "intake_case") return "request";
  return "other";
}

/** Stage colours as hex, for canvas and map layers that cannot take a class. */
const STAGE_HEX: Record<EventStage, string> = {
  trouble: "#e32118",
  register: "#1f7a3e",
  evidence: "#d02670",
  field: "#00a3a3",
  request: "#257de0",
  other: "#737373",
};

/** Colour for an event: its stage's colour, red for trouble, grey for anything else. */
export function eventColour(e: { subjectKind: string; toState: string }): string {
  return STAGE_HEX[eventStage(e)];
}
