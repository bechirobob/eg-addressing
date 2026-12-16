"use client";

// One tag for every lifecycle in the register, on the tones in ui/tone.tsx: outlined is done or
// good, grey fill is moving along, red needs a person, grey text is finished without an outcome.

import { Tag, type Tone } from "@/components/ui/tone";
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

export function StateTag({ vocab, value, className }: { vocab: Vocab; value: string; className?: string }) {
  const { t } = useI18n();
  return (
    <Tag tone={TONES[vocab][value] ?? "neutral"} className={className}>
      {stateLabel(t, vocab, value)}
    </Tag>
  );
}
