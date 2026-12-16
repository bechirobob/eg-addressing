import type { CSSProperties } from "react";

/** A placeholder block in the shape of the content that is on its way. */
export function Skeleton({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`skeleton block rounded-[var(--radius-sm)] bg-line-soft ${className}`} />;
}
