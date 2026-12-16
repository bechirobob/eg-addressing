"use client";

// One status mark for every lifecycle in the register: an icon and the state's name, with no box
// around it. The icon carries the tone from ui/tone.tsx: a dashed ring has not started, a ring with
// a dot is moving along, a tick is done, red with an exclamation needs a person, a dash or a cross
// is finished without an outcome. The name is always written, so colour is never the only signal.

import { CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleMinus, CircleX, type LucideIcon } from "lucide-react";
import type { Tone } from "@/components/ui/tone";
import { useI18n } from "@/i18n/client";
import type { Dict } from "@/i18n/en";

export type Vocab = "intake" | "field" | "record" | "code" | "case" | "release" | "quality";

const TONES: Record<Vocab, Record<string, Tone>> = {
  intake: {
    submitted: "info",
    "under-review": "info",
    "needs-field-check": "info",
    "duplicate-review": "alert",
    "promoted-to-canonical": "good",
    rejected: "neutral",
    closed: "neutral",
  },
  field: {
    assigned: "info",
    "in-progress": "info",
    "field-captured": "info",
    "evidence-under-review": "info",
    "evidence-approved": "good",
    "linked-to-canonical": "good",
    "needs-recapture": "alert",
    "evidence-rejected": "neutral",
    cancelled: "neutral",
  },
  record: { active: "good", disputed: "alert", candidate: "info", "under-review": "info", corrected: "neutral", superseded: "neutral", retired: "neutral", revoked: "neutral" },
  code: { "active-public": "good", "reserved-internal": "info", superseded: "neutral", retired: "neutral", blocked: "alert", revoked: "neutral" },
  case: { submitted: "info", "under-review": "info", "needs-evidence": "alert", approved: "good", resolved: "good", rejected: "neutral", closed: "neutral" },
  release: { draft: "neutral", "approval-requested": "info", approved: "good", published: "good", suspended: "alert", withdrawn: "neutral" },
  quality: { passed: "good", "passed-with-warning": "info", failed: "alert", "not-applicable": "neutral" },
};

export function stateLabel(t: Dict, vocab: Vocab, value: string): string {
  const table = vocab === "quality" ? t.vocab.quality : t.vocab[vocab];
  return (table as Record<string, string>)[value] ?? value;
}

const GLYPH: Record<Tone, { icon: LucideIcon; iconColour: string; text: string }> = {
  good: { icon: CircleCheck, iconColour: "text-green", text: "text-ink-2" },
  info: { icon: CircleDot, iconColour: "text-ink-2", text: "text-ink-2" },
  alert: { icon: CircleAlert, iconColour: "text-route", text: "font-medium text-route-ink" },
  neutral: { icon: CircleMinus, iconColour: "text-ink-3", text: "text-ink-3" },
};

// States that are waiting for their first step, and states that end in a refusal.
const NOT_STARTED = new Set(["submitted", "assigned", "draft", "candidate"]);
const REFUSED = new Set(["rejected", "evidence-rejected", "revoked"]);

export function StateTag({ vocab, value, className = "" }: { vocab: Vocab; value: string; className?: string }) {
  const { t } = useI18n();
  const tone = TONES[vocab][value] ?? "neutral";
  const look = GLYPH[tone];
  const Icon = NOT_STARTED.has(value) ? CircleDashed : REFUSED.has(value) ? CircleX : look.icon;
  return (
    <span className={`inline-flex items-start gap-1.5 text-body-sm leading-5 ${look.text} ${className}`}>
      <Icon className={`mt-[3px] size-3.5 shrink-0 ${NOT_STARTED.has(value) ? "text-ink-3" : look.iconColour}`} strokeWidth={2.25} aria-hidden="true" />
      <span>{stateLabel(t, vocab, value)}</span>
    </span>
  );
}
