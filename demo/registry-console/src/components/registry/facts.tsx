import type { ReactNode } from "react";

/** A label and value row in a fact list (a <dl> with hairline dividers). */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-ink-3">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

export function Facts({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <dl className={`divide-y divide-line/70 text-body ${className}`}>{children}</dl>;
}

/** Quiet centred line for an empty list or tab. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-body text-ink-3">{children}</p>;
}
