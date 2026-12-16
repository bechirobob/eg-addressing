import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fill, formatNumber, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/en";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, pageCount, pageItems } from "@/lib/paging";

/** A count for headings: "100,000+" when counting stopped at the cap. */
export function countText(locale: Locale, total: number, capped = false): string {
  return `${formatNumber(locale, total)}${capped ? "+" : ""}`;
}

const base = "inline-flex items-center justify-center gap-1 rounded-[var(--radius-sm)] border text-body transition-colors";
const live = `${base} border-line-2 text-ink hover:border-ink hover:bg-hover active:scale-[0.97]`;
const off = `${base} border-line text-ink-3 opacity-60`;

/**
 * Pager for a server-paged list: first, previous, numbered pages with gaps, next, last, a choice of
 * rows per page and the row range. Every link keeps the other search params; changing the page
 * size returns to page 1. On phones it folds to previous, "Page 3 of 120" and next. Links are
 * plain, so it works without script and the server clamps whatever page number arrives.
 */
export function Pager({
  t,
  locale,
  path,
  params,
  page,
  pageSize,
  total,
  capped = false,
  pageKey = "page",
  sizeKey = "size",
}: {
  t: Dict;
  locale: Locale;
  path: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  /** True when `total` stopped at the counting cap, so the last page is not known. */
  capped?: boolean;
  pageKey?: string;
  sizeKey?: string;
}) {
  if (total <= PAGE_SIZES[0]) return null;
  const pages = pageCount(total, pageSize);
  const current = Math.min(Math.max(1, page), pages);
  const href = (p: number, size = pageSize) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== pageKey && k !== sizeKey) qs.set(k, v);
    if (size !== DEFAULT_PAGE_SIZE) qs.set(sizeKey, String(size));
    if (p > 1) qs.set(pageKey, String(p));
    const s = qs.toString();
    return s ? `${path}?${s}` : path;
  };
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);
  const n = (v: number) => formatNumber(locale, v);
  const range = fill(capped ? t.common.rowsMore : t.common.rows, { from: n(from), to: n(to), total: n(total) });
  const pagesText = capped ? `${n(pages)}+` : n(pages);
  const label = fill(t.common.page, { page: n(current), pages: pagesText });

  const step = (target: number, enabled: boolean, name: string, size: string, children: ReactNode) =>
    enabled ? (
      <Link href={href(target)} className={`${live} ${size}`} aria-label={name}>
        {children}
      </Link>
    ) : (
      <span className={`${off} ${size}`} aria-disabled="true" aria-label={name}>
        {children}
      </span>
    );

  const hasPrev = current > 1;
  const hasNext = current < pages;
  const icon = "size-4 shrink-0";

  return (
    <nav className="mt-4 border-t border-line pt-4" aria-label={label}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-caption text-ink-3" aria-live="polite">
          {range}
        </p>
        <div className="flex items-center gap-2">
          <span id={`${sizeKey}-label`} className="text-caption text-ink-3">
            {t.common.perPage}
          </span>
          <div role="group" aria-labelledby={`${sizeKey}-label`} className="flex divide-x divide-line-2 overflow-hidden rounded-[var(--radius-sm)] border border-line-2">
            {PAGE_SIZES.map((size) =>
              size === pageSize ? (
                <span key={size} aria-current="true" className="inline-flex h-10 min-w-12 items-center justify-center bg-ink px-3 text-body font-medium text-paper sm:h-9 sm:min-w-11">
                  {size}
                </span>
              ) : (
                <Link key={size} href={href(1, size)} className="inline-flex h-10 min-w-12 items-center justify-center px-3 text-body text-ink transition-colors hover:bg-hover sm:h-9 sm:min-w-11">
                  {size}
                </Link>
              ),
            )}
          </div>
        </div>
      </div>

      {pages > 1 ? (
        <>
          <div className="mt-3 hidden items-center justify-center gap-1.5 sm:flex">
            {step(1, hasPrev, t.common.first, "size-9", <ChevronsLeft className={icon} aria-hidden="true" />)}
            {step(
              current - 1,
              hasPrev,
              t.common.previous,
              "h-9 pl-2 pr-3",
              <>
                <ChevronLeft className={icon} aria-hidden="true" />
                {t.common.previous}
              </>,
            )}
            <ol className="flex items-center gap-1.5">
              {pageItems(current, pages).map((item, i) =>
                item === "gap" ? (
                  <li key={`gap-${i}`} aria-hidden="true" className="w-6 text-center text-body text-ink-3">
                    …
                  </li>
                ) : (
                  <li key={item}>
                    {item === current ? (
                      <span aria-current="page" className={`${base} h-9 min-w-9 border-ink bg-ink px-2 font-medium text-paper`}>
                        {n(item)}
                      </span>
                    ) : (
                      <Link href={href(item)} aria-label={fill(t.common.goToPage, { page: n(item) })} className={`${live} h-9 min-w-9 px-2`}>
                        {n(item)}
                        {capped && item === pages ? "+" : ""}
                      </Link>
                    )}
                  </li>
                ),
              )}
            </ol>
            {step(
              current + 1,
              hasNext,
              t.common.next,
              "h-9 pl-3 pr-2",
              <>
                {t.common.next}
                <ChevronRight className={icon} aria-hidden="true" />
              </>,
            )}
            {capped ? null : step(pages, hasNext, t.common.last, "size-9", <ChevronsRight className={icon} aria-hidden="true" />)}
          </div>

          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:hidden">
            <span className="justify-self-start">
              {step(
                current - 1,
                hasPrev,
                t.common.previous,
                "h-11 min-w-11 px-2.5 min-[420px]:pr-3",
                <>
                  <ChevronLeft className={icon} aria-hidden="true" />
                  <span className="max-[419px]:sr-only">{t.common.previous}</span>
                </>,
              )}
            </span>
            <span className="text-center text-body text-ink-2">{label}</span>
            <span className="justify-self-end">
              {step(
                current + 1,
                hasNext,
                t.common.next,
                "h-11 min-w-11 px-2.5 min-[420px]:pl-3",
                <>
                  <span className="max-[419px]:sr-only">{t.common.next}</span>
                  <ChevronRight className={icon} aria-hidden="true" />
                </>,
              )}
            </span>
          </div>
        </>
      ) : null}
    </nav>
  );
}
