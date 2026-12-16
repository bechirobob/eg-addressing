"use client";

// Filters live in the URL, so a filtered view can be shared, bookmarked and walked back with the
// browser. On phones the search box stays in view and the other filters fold behind one button,
// so the list starts near the top of the screen. Changing one replaces the URL inside a transition: the results stay on screen, dimmed,
// until the new ones arrive, then settle in.

import { ChevronDown, LoaderCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { motion } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";

export type FilterField =
  | { key: string; kind: "search"; label: string; width?: string }
  | { key: string; kind: "select"; label: string; options: { value: string; label: string }[] };

/** `also` names URL filters set outside these fields (such as a table key) that "Clear filters" should count. */
export function Filtered({ fields, total, children, tour, also = [] }: { fields: FilterField[]; total?: ReactNode; children: ReactNode; tour?: string; also?: string[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const active = fields.some((f) => params.get(f.key)) || also.some((key) => params.get(key));
  const chosen = fields.filter((f) => f.kind === "select" && params.get(f.key)).length;
  const folding = fields.some((f) => f.kind === "select");
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <div data-tour={tour} className="flex flex-wrap items-end gap-2.5">
        {fields.map((field) =>
          field.kind === "search" ? (
            <SearchField key={field.key} label={field.label} value={params.get(field.key) ?? ""} onChange={(v) => apply(field.key, v)} width={field.width} />
          ) : (
            <div key={field.key} className={open ? "contents" : "hidden sm:contents"}>
              <SelectField field={field} value={params.get(field.key) ?? ""} onChange={(v) => apply(field.key, v)} />
            </div>
          ),
        )}
        {folding ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className={`inline-flex h-10 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-body ring-1 ring-inset transition-colors active:scale-[0.97] sm:hidden ${open ? "bg-sheet text-ink ring-ink-3" : "text-ink ring-line-2"}`}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            {t.common.filters}
            {chosen ? <span className="grid h-5 min-w-5 place-items-center rounded-[var(--radius-xs)] bg-ink px-1 text-caption font-medium text-paper tabular-nums">{chosen}</span> : null}
          </button>
        ) : null}
        {active ? (
          <button
            type="button"
            onClick={() => {
              // Clearing filters keeps the view itself: the tab and the rows-per-page choice.
              const next = new URLSearchParams();
              for (const keep of ["tab", "size", "view"]) if (params.get(keep)) next.set(keep, params.get(keep)!);
              const qs = next.toString();
              startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-body text-ink-2 transition-colors hover:bg-hover hover:text-ink active:scale-[0.97]"
          >
            <X className="size-4" aria-hidden="true" />
            {t.common.clearFilters}
          </button>
        ) : null}
        <span className="ml-auto flex h-10 items-center gap-2 text-caption text-ink-3" aria-live="polite">
          {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : null}
          {total}
        </span>
      </div>
      <motion.div className="mt-4" animate={{ opacity: pending ? 0.45 : 1 }} transition={{ duration: 0.18 }} aria-busy={pending}>
        {children}
      </motion.div>
    </div>
  );
}

function SearchField({ label, value, onChange, width = "w-full sm:w-64" }: { label: string; value: string; onChange: (v: string) => void; width?: string }) {
  const [text, setText] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);
  useEffect(() => {
    if (text === last.current) return;
    const id = window.setTimeout(() => {
      last.current = text.trim();
      onChange(text.trim());
    }, 300);
    return () => window.clearTimeout(id);
  }, [text, onChange]);
  return (
    <label className={`flex flex-col gap-1 ${width}`}>
      <span className="text-caption font-medium text-ink-3">{label}</span>
      <span className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          type="search"
          value={text}
          maxLength={60}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          className="h-10 w-full rounded-[var(--radius-sm)] border border-line-2 bg-paper pl-9 pr-3 text-body text-ink caret-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ink-3 focus:border-ink focus:shadow-[0_0_0_3px_var(--color-line-2)]"
        />
      </span>
    </label>
  );
}

function SelectField({ field, value, onChange }: { field: Extract<FilterField, { kind: "select" }>; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-caption font-medium text-ink-3">{field.label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-10 max-w-[15rem] appearance-none rounded-[var(--radius-sm)] border bg-paper pl-3 pr-9 text-body outline-none transition-[border-color,box-shadow] hover:border-ink-3 focus:border-ink focus:shadow-[0_0_0_3px_var(--color-line-2)] ${value ? "border-ink text-ink" : "border-line-2 text-ink-2"}`}
        >
          <option value="">{t.common.all}</option>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
      </span>
    </label>
  );
}
