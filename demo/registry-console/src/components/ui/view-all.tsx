import { ChevronRight } from "lucide-react";
import Link from "next/link";

/** The link under a short preview that opens the dedicated, paged list. */
export function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mt-3 inline-flex h-10 items-center gap-1 rounded-[var(--radius-sm)] border border-line-2 px-3 text-body text-ink transition-colors hover:border-ink hover:bg-hover active:scale-[0.97]"
    >
      {label}
      <ChevronRight className="size-4" aria-hidden="true" />
    </Link>
  );
}
