// The phone form of a table: one tappable row per record, shown below 640px where the table is
// hidden. The whole row is the link; the primary line names the thing, up to two quiet lines add
// context, `aside` carries the state tag, and a chevron marks it as something to open. Rows with no
// destination render without the link and the chevron. Because the row is one link, `primary`
// and the secondary lines must be plain text, never nested links.
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export interface RowItem {
  key: string;
  href: string | null;
  primary: ReactNode;
  secondary?: ReactNode;
  tertiary?: ReactNode;
  /** A state tag or similar, right of the text. */
  aside?: ReactNode;
  /** A small mark before the text, such as a colour dot. */
  lead?: ReactNode;
}

const row = "flex min-h-14 items-center gap-3 px-2 py-2.5";

export function RowList({ items, tour, className = "" }: { items: RowItem[]; tour?: string; className?: string }) {
  return (
    <ul data-tour={tour} className={`-mx-2 divide-y divide-line/70 border-y border-line/70 sm:hidden ${className}`}>
      {items.map((item) => {
        const body = (
          <>
            {item.lead ? <span className="shrink-0">{item.lead}</span> : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-medium text-ink">{item.primary}</span>
              {item.secondary ? <span className="block truncate text-body-sm text-ink-2">{item.secondary}</span> : null}
              {item.tertiary ? <span className="block truncate text-caption text-ink-3">{item.tertiary}</span> : null}
            </span>
            {item.aside ? <span className="shrink-0">{item.aside}</span> : null}
            {item.href ? <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" /> : null}
          </>
        );
        return (
          <li key={item.key}>
            {item.href ? (
              <Link href={item.href} className={`${row} transition-colors active:bg-hover`}>
                {body}
              </Link>
            ) : (
              <div className={row}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
