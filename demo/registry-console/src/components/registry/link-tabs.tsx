import Link from "next/link";

/** Underlined tabs that are links, for views whose state lives in the URL. */
export function LinkTabs({ tabs, active, label, tour }: { tabs: { key: string; href: string; label: string; count?: string }[]; active: string; label: string; tour?: string }) {
  return (
    <nav aria-label={label} data-tour={tour} className="flex h-10 gap-5 overflow-x-auto border-b border-line">
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-body transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-ink after:transition-opacity ${on ? "font-medium text-ink after:opacity-100" : "text-ink-2 after:opacity-0 hover:text-ink"}`}
          >
            {tab.label}
            {tab.count ? <span className="text-caption font-normal text-ink-3">{tab.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
