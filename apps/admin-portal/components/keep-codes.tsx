import type { ReactNode } from 'react';

const CODE = /\b(?:AN|BI|RM)-[A-Z]{4}-\d{4}\b/g;

/** Wraps each address code in a span that keeps it on one line; a break at its hyphens misreads it. */
export function keepCodes(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(CODE)) {
    const at = match.index ?? 0;
    parts.push(
      text.slice(last, at),
      <span key={at} className="code-nowrap">
        {match[0]}
      </span>,
    );
    last = at + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}
