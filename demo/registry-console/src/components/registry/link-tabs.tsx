import Link from "next/link";

/**
 * Underlined tabs that are links, for views whose state lives in the URL. On phones the tabs share
 * the width in equal cells and long names wrap, so no tab sits off screen behind a sideways scroll.
 */
export function LinkTabs({ tabs, active, label, tour }: { tabs: { key: string; href: string; label: string; count?: string }[]; active: string; label: string; tour?: string }) {
  return (
    <nav aria-label={label} data-tour={tour} className="flex min-h-10 gap-5 overflow-x-auto border-b border-line max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-3">
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-body transition-colors max-sm:min-h-11 max-sm:flex-wrap max-sm:justify-center max-sm:gap-x-1.5 max-sm:gap-y-0 max-sm:whitespace-normal max-sm:py-1.5 max-sm:text-center max-sm:leading-tight after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-ink after:transition-opacity ${on ? "font-medium text-ink after:opacity-100" : "text-ink-2 after:opacity-0 hover:text-ink"}`}
          >
            {tab.label}
            {tab.count ? <span className="text-caption font-normal text-ink-3">{tab.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
