"use client";

// The console frame: a white sidebar on the left with the register's sections in groups, a top
// bar with search and the live clock, the simulated-data strip, then the page. On phones it works
// like an installed app: a short top bar, a tab bar at the bottom for the four busiest sections,
// and every other section in a sheet that rises from the bottom. The active section sits on a grey
// ground that slides between items as the page changes.

import { AnimatePresence, motion, useDragControls } from "motion/react";
import { Ellipsis, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LiveProvider } from "@/components/live/live-provider";
import { BeCoreOpsMark, BeCoreOpsSignature } from "@/components/ui/becoreops";
import { Emblem } from "@/components/ui/brand";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { TourButton, TourProvider } from "@/components/tour/tour";
import { useI18n } from "@/i18n/client";
import { BASE_PATH } from "@/lib/base-path";
import { spring } from "@/lib/motion";
import { CommandMenu, SearchShortcut, type CommandPage } from "./command-menu";
import { LiveClock } from "./live-clock";
import { NAV, NAV_GROUPS, type NavItem, type NavKey } from "./nav-items";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Where the company mark and the coat of arms lead: the front page the visit started on. Under a
 * sub-path the console shares its host with the public site, whose home is the host root and lies
 * outside this app, so a plain anchor goes there (next/link would put the sub-path back). On a host
 * of its own, the console's overview is the start.
 */
function StartLink({ className, label, children }: { className: string; label?: (destination: string) => string; children: ReactNode }) {
  const { t } = useI18n();
  const destination = BASE_PATH ? t.common.siteHome : t.nav.overview;
  const props = { title: destination, "aria-label": label?.(destination), className };
  return BASE_PATH ? (
    <a href="/" {...props}>
      {children}
    </a>
  ) : (
    <Link href="/" {...props}>
      {children}
    </Link>
  );
}

/** The company's wordmark, then the coat of arms and the register's name. */
function Masthead() {
  const { t } = useI18n();
  return (
    <StartLink className="flex min-w-0 flex-col items-start gap-4 rounded-[var(--radius-sm)]">
      <BeCoreOpsMark height={18} />
      <motion.span initial="hidden" animate="shown" whileHover="lively" className="flex min-w-0 items-center gap-2.5">
        <span className="flex shrink-0">
          <Emblem height={30} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 text-[14px] font-semibold leading-[17px] text-ink">{t.board.title}</span>
          <span className="truncate text-caption leading-4 text-ink-3">{t.common.republic}</span>
        </span>
      </motion.span>
    </StartLink>
  );
}

/** The phone top bar's lockup: the company's wordmark beside the coat of arms. */
function CompactMasthead() {
  const { t } = useI18n();
  return (
    <StartLink label={(destination) => (BASE_PATH ? destination : t.board.title)} className="flex min-w-0 items-center gap-3 rounded-[var(--radius-sm)]">
      <BeCoreOpsMark height={15} />
      <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
      <motion.span initial="hidden" animate="shown" className="flex shrink-0">
        <Emblem height={26} />
      </motion.span>
    </StartLink>
  );
}

/**
 * Each section's icon tile, tinted at rest and solid for the page in view. Tiles take the colour of
 * the stage they belong to, the same colour that stage has in every chart: green the register,
 * blue requests, teal field visits, magenta evidence and yellow corrections. Ink marks the
 * overview and releases, grey the system pages. Red stays out so it keeps meaning trouble.
 */
const TILE: Record<NavKey, { rest: string; active: string }> = {
  overview: { rest: "bg-sheet text-ink ring-1 ring-inset ring-line group-hover:bg-line-soft", active: "bg-ink text-paper" },
  map: { rest: "bg-field text-green group-hover:bg-field-2", active: "bg-green text-paper" },
  addresses: { rest: "bg-field text-green group-hover:bg-field-2", active: "bg-green text-paper" },
  places: { rest: "bg-field text-green group-hover:bg-field-2", active: "bg-green text-paper" },
  requests: { rest: "bg-blue-soft text-blue-ink group-hover:bg-blue/20", active: "bg-blue text-paper" },
  field: { rest: "bg-teal-soft text-teal-ink group-hover:bg-teal/20", active: "bg-teal text-paper" },
  review: { rest: "bg-magenta-soft text-magenta-ink group-hover:bg-magenta/15", active: "bg-magenta text-paper" },
  corrections: { rest: "bg-signal-soft text-ink group-hover:bg-signal/45", active: "bg-signal text-ink" },
  releases: { rest: "bg-sheet text-ink ring-1 ring-inset ring-line group-hover:bg-line-soft", active: "bg-ink text-paper" },
  activity: { rest: "bg-sheet text-ink-3 group-hover:bg-line-soft", active: "bg-ink-3 text-paper" },
  system: { rest: "bg-sheet text-ink-3 group-hover:bg-line-soft", active: "bg-ink-3 text-paper" },
};

/** Sections in their groups. `layoutGroup` keeps the sliding bar of the sidebar and the sheet apart. */
function SectionList({ pathname, label, layoutGroup, tour }: { pathname: string; label: (item: NavItem) => string; layoutGroup: string; tour?: string }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t.nav.sections} data-tour={tour} className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group}>
          <p className="px-2 pb-1.5 text-caption font-medium text-ink-3">{t.nav.groups[group]}</p>
          <ul className="flex flex-col gap-[2px]">
            {NAV.filter((item) => item.group === group).map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex h-10 items-center gap-2.5 rounded-[var(--radius-sm)] px-2 text-body-sm transition-colors duration-150 ${
                      active ? "font-medium text-ink" : "text-ink-2 hover:bg-hover hover:text-ink"
                    }`}
                  >
                    {active ? <motion.span layoutId={`${layoutGroup}-active`} transition={spring.ui} className="absolute inset-0 rounded-[var(--radius-sm)] bg-sheet" /> : null}
                    <span aria-hidden="true" className={`relative grid size-6 shrink-0 place-items-center rounded-[var(--radius-sm)] transition-colors duration-200 ${active ? TILE[item.key].active : TILE[item.key].rest}`}>
                      <Icon className="size-3.5" strokeWidth={2.25} />
                    </span>
                    <span className="relative truncate">{label(item)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The phone tab bar: the four busiest sections, then More for the rest. */
function TabBar({ pathname, moreOpen, onMore }: { pathname: string; moreOpen: boolean; onMore: () => void }) {
  const { t } = useI18n();
  const tabs = NAV.filter((item) => item.mobile).sort((a, b) => (a.mobile ?? 0) - (b.mobile ?? 0));
  const elsewhere = !tabs.some((item) => isActive(pathname, item.href));
  const cell = "flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] leading-none transition-colors duration-150 active:scale-[0.96]";
  return (
    <nav aria-label={t.nav.menu} data-tour="tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5 px-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
          return (
            <li key={item.key} className="min-w-0">
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`${cell} ${active ? "font-medium text-ink" : "text-ink-3"}`}>
                <span aria-hidden="true" className={`grid h-7 w-10 place-items-center rounded-[var(--radius-sm)] transition-colors duration-200 ${active ? TILE[item.key].active : TILE[item.key].rest}`}>
                  <Icon className="size-4" strokeWidth={2.25} />
                </span>
                <span className="max-w-full truncate px-0.5">{t.nav.tab[item.key as keyof typeof t.nav.tab]}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0">
          <button type="button" onClick={onMore} aria-expanded={moreOpen} aria-controls="section-menu" className={`${cell} ${elsewhere || moreOpen ? "font-medium text-ink" : "text-ink-3"}`}>
            <span aria-hidden="true" className={`grid h-7 w-10 place-items-center rounded-[var(--radius-sm)] transition-colors duration-200 ${elsewhere ? "bg-ink text-paper" : "bg-sheet text-ink ring-1 ring-inset ring-line"}`}>
              <Ellipsis className="size-4" strokeWidth={2.25} />
            </span>
            <span className="max-w-full truncate px-0.5">{t.nav.more}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const drag = useDragControls();

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const label = (item: NavItem) => t.nav[item.key];
  const pages: CommandPage[] = NAV.map((item) => ({ key: item.key, href: item.href, label: label(item), icon: item.icon }));

  return (
    <LiveProvider>
      <TourProvider>
      <div className="flex min-h-dvh bg-paper">
        <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col border-r border-line-soft bg-paper lg:flex">
          <div className="shrink-0 px-5 pb-4 pt-5">
            <Masthead />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5 pt-2">
            <SectionList pathname={pathname} label={label} layoutGroup="sidebar" tour="nav" />
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t border-line-soft px-3 py-3">
            <TourButton variant="row" />
            <div data-tour="language" className="self-start">
              <LanguageToggle size="sm" />
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
          <header className="sticky top-0 z-40 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
            <div className="flex h-14 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:h-16 lg:px-8">
              <div className="min-w-0 lg:hidden">
                <CompactMasthead />
              </div>
              <button
                type="button"
                data-tour="search"
                onClick={() => setSearchOpen(true)}
                aria-haspopup="dialog"
                aria-keyshortcuts="Meta+K Control+K"
                aria-label={t.nav.search.label}
                className="ml-auto flex h-9 items-center gap-2 rounded-[var(--radius-sm)] px-2.5 text-body-sm text-ink-3 ring-1 ring-inset ring-line-2 transition-colors duration-150 hover:text-ink hover:ring-ink-3 md:w-72 lg:ml-0 lg:w-full lg:max-w-md"
              >
                <Search className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden truncate md:inline">{t.nav.search.placeholder}</span>
                <SearchShortcut className="ml-auto hidden md:inline-flex" />
              </button>
              <div className="flex items-center gap-2 lg:ml-auto">
                <div data-tour="clock" className="flex">
                  <LiveClock />
                </div>
                <TourButton variant="icon" />
              </div>
            </div>
          </header>

          <p data-tour="demo" className="border-b border-line bg-sheet">
            <span className="flex items-center gap-2.5 px-4 py-2 text-caption text-ink-2 sm:px-6 lg:px-8">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[1px] bg-signal ring-1 ring-ink/20" />
              {t.common.demoBanner}
            </span>
          </p>

          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>

          <footer className="border-t border-line" data-tour="footer">
            <div className="flex flex-col gap-5 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
              <p className="max-w-[56ch] text-caption text-ink-3">{t.board.footer}</p>
              <div data-morph-host className="flex flex-col items-start gap-1.5 sm:items-end">
                <StartLink label={(destination) => `${t.common.developedBy} BeCoreOps. ${destination}`} className="flex rounded-[var(--radius-sm)]">
                  <BeCoreOpsSignature height={20} lead={t.common.developedBy} />
                </StartLink>
                <span className="text-caption text-ink-3">{t.common.forGovernment}</span>
              </div>
            </div>
          </footer>
        </div>
      </div>

      <TabBar pathname={pathname} moreOpen={menuOpen} onMore={() => setMenuOpen((open) => !open)} />

      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} pages={pages} />

      <AnimatePresence>
        {menuOpen ? (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-ink/40 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
            />
            <motion.div
              id="section-menu"
              role="dialog"
              aria-modal="true"
              aria-label={t.nav.sections}
              className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-[var(--radius-lg)] border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-float)] lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%", transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
              transition={spring.sheet}
              drag="y"
              dragControls={drag}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.7 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 500) setMenuOpen(false);
              }}
            >
              {/* The handle and the title row drag the sheet down; the list below scrolls on its own. */}
              <div className="shrink-0 cursor-grab touch-none select-none px-4 pt-2 active:cursor-grabbing" onPointerDown={(e) => drag.start(e)}>
                <span aria-hidden="true" className="mx-auto block h-1 w-10 rounded-[2px] bg-line-2" />
                <div className="flex h-12 items-center justify-between gap-3">
                  <p className="text-heading-xs text-ink">{t.nav.sections}</p>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-sm)] text-ink ring-1 ring-inset ring-line-2 active:scale-[0.94]"
                    aria-label={t.nav.closeMenu}
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-1">
                <SectionList pathname={pathname} label={label} layoutGroup="sheet" />
              </div>
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-3">
                <LanguageToggle size="sm" />
                <span className="min-w-0 truncate text-caption text-ink-3">{t.common.republic}</span>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
      </TourProvider>
    </LiveProvider>
  );
}
