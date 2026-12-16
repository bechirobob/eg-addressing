import type { Dict } from "@/i18n/en";

export type VocabGroup = keyof Dict["vocab"];

/** Plain words for a controlled value. Server and client safe; unknown values show as stored. */
export function vocab(t: Dict, group: VocabGroup, value: string | null | undefined): string {
  if (!value) return "–";
  return (t.vocab[group] as Record<string, string>)[value] ?? value;
}

/** The values of a vocabulary group as select options, in dictionary order. */
export function vocabOptions(t: Dict, group: VocabGroup, only?: readonly string[]): { value: string; label: string }[] {
  const table = t.vocab[group] as Record<string, string>;
  return Object.entries(table)
    .filter(([value]) => !only || only.includes(value))
    .map(([value, label]) => ({ value, label }));
}
