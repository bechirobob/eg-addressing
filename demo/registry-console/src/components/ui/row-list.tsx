// The narrow form of a table: one tappable row per record, shown while the space the table would
// get is too narrow for its columns (see ListOrTable). A phone, a tablet in portrait and a laptop
// with the sidebar open all get this list rather than a table that scrolls sideways. The whole row
// is the link; the primary line names the thing, up to two quiet lines add context, `aside`
// carries the state tag, and a chevron marks it as something to open. Rows with no destination
// render without the link and the chevron. Because the row is one link, `primary` and the
// secondary lines must be plain text, never nested links.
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

/** Container widths at which the table replaces the list. Static strings so Tailwind can see them. */
export const SWITCH = {
  xl: { list: "@xl:hidden", table: "hidden @xl:block" },
  "2xl": { list: "@2xl:hidden", table: "hidden @2xl:block" },
  "3xl": { list: "@3xl:hidden", table: "hidden @3xl:block" },
  "4xl": { list: "@4xl:hidden", table: "hidden @4xl:block" },
} as const;
export type SwitchAt = keyof typeof SWITCH;

/**
 * The box a list and its table share. Both read its width, so the switch follows the room the
 * content actually has (sidebar open or folded, any screen), never the window alone.
 */
export function ListOrTable({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`@container min-w-0 ${className}`}>{children}</div>;
}

export function RowList({ items, tour, className = "", until = "3xl" }: { items: RowItem[]; tour?: string; className?: string; until?: SwitchAt }) {
  return (
    <ul data-tour={tour} className={`-mx-2 divide-y divide-line/70 border-y border-line/70 ${SWITCH[until].list} ${className}`}>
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
