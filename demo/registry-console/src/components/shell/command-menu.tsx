"use client";

// Search menu for the console, opened with Cmd/Ctrl+K or the Search row in the rail. Pages and
// actions filter in the browser; codes, requests, releases and districts come from /api/search.
import { CornerDownLeft, FileText, Languages, LoaderCircle, MapPin, MapPinned, Newspaper, Search, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore, useTransition, type KeyboardEvent } from "react";
import { Kbd } from "@/components/ui/kbd";
import { setLocale } from "@/i18n/actions";
import { useI18n } from "@/i18n/client";
import { fill } from "@/i18n/config";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { withBase } from "@/lib/base-path";

export interface CommandPage {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
}

interface Found {
  kind: "address" | "request" | "release" | "place";
  label: string;
  detail: string | null;
  code: string | null;
  href: string;
}

interface Lookup {
  q: string;
  rows: Found[];
  failed: boolean;
}

const KIND_ICON: Record<Found["kind"], LucideIcon> = { address: MapPin, request: FileText, release: Newspaper, place: MapPinned };

type Group = "pages" | "results" | "actions";

interface Entry {
  id: string;
  group: Group;
  icon: LucideIcon;
  label: string;
  detail?: string;
  code?: string;
  run: () => void;
}

const MIN_QUERY = 2;
const DEBOUNCE_MS = 180;

const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const noSubscribe = () => () => {};
const readModKey = () => (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "⌘" : "Ctrl");

/** The modifier key name for this platform, or null while rendering on the server. */
function useModKey() {
  return useSyncExternalStore(noSubscribe, readModKey, () => null);
}

export function SearchShortcut({ className }: { className?: string }) {
  const mod = useModKey();
  if (!mod) return null;
  return <Kbd className={className}>{mod === "⌘" ? "⌘K" : "Ctrl K"}</Kbd>;
}

export function CommandMenu({
  open,
  onOpenChange,
  pages,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pages: CommandPage[];
}) {
  const { t } = useI18n();
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay data-slot="command-overlay" className="fixed inset-0 z-[60] bg-ink/20" />
        <Dialog.Content
          data-slot="command-content"
          aria-describedby={undefined}
          className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-h-[calc(100dvh-24px)] max-w-[560px] origin-top flex-col overflow-hidden rounded-[var(--radius-md)] border border-line bg-paper shadow-[var(--shadow-float)] outline-none sm:top-[12vh] sm:max-h-[76vh]"
        >
          <Dialog.Title className="sr-only">{t.nav.search.label}</Dialog.Title>
          {/* Mounted only while open, so every opening starts from an empty query. */}
          <Palette pages={pages} close={close} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Palette({ pages, close }: { pages: CommandPage[]; close: () => void }) {
  const { t, locale } = useI18n();
  const s = t.nav.search;
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [active, setActive] = useState(0);
  const uid = useId();
  const listId = `${uid}-list`;

  const term = query.trim();
  const wantsHouseholds = term.length >= MIN_QUERY;
  // The last answer stays on screen while the next one loads, so rows do not flicker per key.
  const found = wantsHouseholds ? lookup : null;
  const pending = wantsHouseholds && lookup?.q !== term;

  useEffect(() => {
    if (!wantsHouseholds) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(withBase(`/api/search?q=${encodeURIComponent(term)}`), { signal: controller.signal });
        if (!res.ok) throw new Error(`search ${res.status}`);
        const body = (await res.json()) as { rows: Found[] };
        setLookup({ q: term, rows: body.rows, failed: false });
      } catch {
        if (!controller.signal.aborted) setLookup({ q: term, rows: [], failed: true });
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, wantsHouseholds]);

  const entries = useMemo(() => {
    const go = (href: string) => {
      close();
      router.push(href);
    };
    const needle = fold(term);
    const matches = (label: string) => !needle || fold(label).includes(needle);
    const list: Entry[] = [];

    for (const page of pages) {
      if (matches(page.label)) list.push({ id: `page-${page.key}`, group: "pages", icon: page.icon, label: page.label, run: () => go(page.href) });
    }

    if (found) {
      found.rows.forEach((row, index) => {
        list.push({
          id: `result-${index}-${row.href}`,
          group: "results",
          icon: KIND_ICON[row.kind],
          label: row.label,
          detail: row.detail ?? undefined,
          code: row.code ?? undefined,
          run: () => go(row.href),
        });
      });
    }

    const other = locale === "en" ? "es" : "en";
    const actions: Entry[] = [
      {
        id: "action-language",
        group: "actions",
        icon: Languages,
        label: s.otherLanguage,
        run: () => {
          close();
          setLocale(other);
          startTransition(() => router.refresh());
        },
      },
    ];
    for (const action of actions) if (matches(action.label)) list.push(action);
    return list;
  }, [term, pages, found, locale, s, close, router]);

  const current = Math.min(active, Math.max(entries.length - 1, 0));
  const optionId = (entry: Entry) => `${uid}-${entry.id}`;
  const activeEntry = entries[current];
  const activeId = activeEntry ? optionId(activeEntry) : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!entries.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % entries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + entries.length) % entries.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      activeEntry?.run();
    }
  };

  const groups: { key: Group; label: string }[] = [
    { key: "pages", label: s.pages },
    { key: "results", label: s.results },
    { key: "actions", label: s.actions },
  ];

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
        {pending ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-ink-3" aria-hidden="true" />
        ) : (
          <Search className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
        )}
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-label={s.label}
          aria-busy={pending}
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={s.placeholder}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
        />
        <Kbd className="hidden sm:inline-flex">Esc</Kbd>
      </div>

      <div id={listId} role="listbox" aria-label={s.label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {groups.map((group) => {
          const items = entries.filter((entry) => entry.group === group.key);
          const failed = group.key === "results" && found?.failed && found.q === term;
          if (!items.length && !failed) return null;
          const labelId = `${uid}-group-${group.key}`;
          return (
            <div key={group.key} role="group" aria-labelledby={labelId} className="pb-1 last:pb-0">
              <p id={labelId} className="px-2 pb-1 pt-2 text-caption font-medium text-ink-3">
                {group.label}
              </p>
              {failed ? <p className="px-2 py-2 text-body text-ink-2">{s.failed}</p> : null}
              {items.map((entry) => {
                const index = entries.indexOf(entry);
                const on = index === current;
                const Icon = entry.icon;
                return (
                  <div
                    key={entry.id}
                    id={optionId(entry)}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => {
                      if (!on) setActive(index);
                    }}
                    onClick={entry.run}
                    className={cn(
                      "relative z-0 flex min-h-10 cursor-pointer select-none items-center gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-body transition-colors duration-100",
                      on ? "text-ink" : "text-ink-2",
                    )}
                  >
                    {on && <motion.span layoutId={`${uid}-active`} transition={spring.ui} aria-hidden="true" className="absolute inset-0 -z-10 rounded-[var(--radius-sm)] bg-sheet" />}
                    <Icon className={cn("size-4 shrink-0", on ? "text-ink" : "text-ink-3")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">
                      {entry.label}
                      {entry.detail ? <span className="ml-2 text-caption text-ink-3">{entry.detail}</span> : null}
                    </span>
                    {entry.code ? <span className="hidden shrink-0 font-mono text-caption text-ink-2 sm:inline">{entry.code}</span> : null}
                    <CornerDownLeft className={cn("size-3.5 shrink-0 text-ink-3", on ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          );
        })}
        {!entries.length && !pending && !(found?.failed && found.q === term) ? (
          <p className="px-2 py-6 text-center text-body text-ink-2">{s.empty}</p>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {pending ? "" : fill(s.count, { count: entries.length })}
      </p>
    </>
  );
}
