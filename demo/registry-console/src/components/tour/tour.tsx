"use client";

// The guided tour: one walk through the whole console. The overlay blocks and dims the page through
// the spotlight's own shadow, a card explains each part, and the tour changes pages by itself,
// waiting for the next target to exist before it shows a step. Steps whose target is missing or
// hidden at the current width are skipped. Escape closes and remembers the step.

import { Compass, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { buttonClass } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/client";
import { fill } from "@/i18n/config";
import { tourText } from "@/i18n/tour";
import { withBase, withoutBase } from "@/lib/base-path";
import { spring } from "@/lib/motion";
import { useRailFolded } from "@/lib/rail";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { TOUR_STEPS, type TourStep, type TourStepId } from "./steps";

const STEPS: readonly TourStep[] = TOUR_STEPS;
const STORAGE = "registry-console.tour";
const PAD = 6;
const PHONE = 640;
const ARRIVE_MS = 5000;
const HIDDEN_MS = 400;

interface Saved {
  step: number;
  record: string | null;
}

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE);
    if (!raw) return { step: 0, record: null };
    const data: unknown = JSON.parse(raw);
    if (typeof data === "number") return { step: data > 0 && data < STEPS.length ? data : 0, record: null };
    const { step, record } = data as { step?: unknown; record?: unknown };
    const n = typeof step === "number" && step > 0 && step < STEPS.length ? step : 0;
    return { step: n, record: typeof record === "string" && record.startsWith("/addresses/") ? record : null };
  } catch {
    return { step: 0, record: null };
  }
}

function writeSaved(saved: Saved | null) {
  try {
    if (!saved || saved.step <= 0) window.localStorage.removeItem(STORAGE);
    else window.localStorage.setItem(STORAGE, JSON.stringify(saved));
  } catch {
    // Private mode or storage disabled: the tour still runs, it just will not resume.
  }
}

/** Every element carrying this tour key, on screen or not. */
function present(name: string): boolean {
  return document.querySelector(`[data-tour="${name}"]`) !== null;
}

/** The first element carrying this tour key that is on screen at the current width. */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

/** Fixed and sticky parts of the shell stay put however the page scrolls. */
function isPinned(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
    const position = getComputedStyle(n).position;
    if (position === "fixed" || position === "sticky") return true;
  }
  return false;
}

/** Resolves true when `test` passes, false on timeout, when the test answers "stop" or when the run was replaced. */
function until(test: () => boolean | "stop", ms: number, alive: () => boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const started = performance.now();
    const tick = () => {
      if (!alive()) return resolve(false);
      const result = test();
      if (result === "stop") return resolve(false);
      if (result) return resolve(true);
      if (performance.now() - started > ms) return resolve(false);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/** A target on screen, or false once it is clearly hidden at this width or never arrives. */
function waitTarget(name: string, alive: () => boolean): Promise<boolean> {
  let hiddenSince: number | null = null;
  return until(
    () => {
      if (findTarget(name)) return true;
      if (!present(name)) {
        hiddenSince = null;
        return false;
      }
      const now = performance.now();
      hiddenSince ??= now;
      // Present but not drawn: the step belongs to another width, so skip without waiting out the clock.
      return now - hiddenSince > HIDDEN_MS ? "stop" : false;
    },
    ARRIVE_MS,
    alive,
  );
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const sameBox = (a: Box | null, b: Box) => a != null && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/**
 * Where the card goes beside a highlighted box: below, above, right, then left, the first side
 * it fits on without covering the box. Only when none fits does it sit in the bottom corner.
 */
function placeCard(b: Box, cw: number, ch: number, vw: number, vh: number) {
  const gap = 12;
  const edge = 12;
  // Targets in the side rail get the card beside them; below them it would cover the rest of the rail.
  if (b.x + b.w <= 280 && b.x + b.w + gap + cw <= vw - edge) return { x: b.x + b.w + gap, y: clamp(b.y, edge, vh - ch - edge) };
  if (b.y + b.h + gap + ch <= vh - edge) return { x: clamp(b.x, edge, vw - cw - edge), y: b.y + b.h + gap };
  if (b.y - gap - ch >= edge) return { x: clamp(b.x, edge, vw - cw - edge), y: b.y - gap - ch };
  const y = clamp(b.y, edge, vh - ch - edge);
  if (b.x + b.w + gap + cw <= vw - edge) return { x: b.x + b.w + gap, y };
  if (b.x - gap - cw >= edge) return { x: b.x - gap - cw, y };
  return { x: vw - cw - 24, y: vh - ch - 24 };
}

interface Session {
  start: number;
  record: string | null;
  resumed: boolean;
}

const TourContext = createContext<{ open: () => void; running: boolean } | null>(null);

/** Starts the tour from anywhere under the provider. */
export function useTour() {
  return useContext(TourContext) ?? { open: () => {}, running: false };
}

export function TourProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback(() => {
    const saved = readSaved();
    opener.current = document.activeElement as HTMLElement | null;
    setSession({ start: saved.step, record: saved.record, resumed: saved.step > 0 });
  }, []);

  const close = useCallback(() => {
    setSession(null);
    requestAnimationFrame(() => opener.current?.focus?.());
  }, []);

  const value = useMemo(() => ({ open, running: session !== null }), [open, session]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {session && <TourOverlay session={session} onClose={close} />}
    </TourContext.Provider>
  );
}

const SWATCH: Record<string, string> = {
  blue: "bg-blue",
  teal: "bg-teal",
  magenta: "bg-magenta",
  green: "bg-green",
  red: "bg-route",
  ink: "bg-ink",
};

/**
 * Step copy: a blank line starts a paragraph, **words** get a highlighter, and [[blue]] draws a
 * small swatch of that stage colour before the word that names it.
 */
function TourCopy({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((paragraph, p) => (
    <p key={p} className={p ? "mt-2.5" : undefined}>
      {paragraph.split(/(\*\*[^*]+\*\*|\[\[[a-z]+\]\])/).map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={i} className="rounded-[2px] bg-field-2 px-[3px] font-medium text-ink [-webkit-box-decoration-break:clone] [box-decoration-break:clone]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        const swatch = /^\[\[([a-z]+)\]\]$/.exec(part);
        if (swatch) return SWATCH[swatch[1]] ? <span key={i} aria-hidden="true" className={`mr-0.5 inline-block size-2.5 rounded-[2px] align-[-1px] ${SWATCH[swatch[1]]}`} /> : null;
        return part;
      })}
    </p>
  ));
}

function TourOverlay({ session, onClose }: { session: Session; onClose: () => void }) {
  const { locale } = useI18n();
  const tx = tourText[locale];
  const reduce = useReducedMotion();
  const router = useRouter();
  const titleId = useId();
  const bodyId = useId();

  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(true);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ x: number; y: number } | null>(null);
  const [phone, setPhone] = useState(false);
  const [dockTop, setDockTop] = useState(false);
  const [resumed, setResumed] = useState(session.resumed);
  const [mounted, setMounted] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const run = useRef(0);
  const indexRef = useRef<number | null>(null);
  const busyRef = useRef(true);
  const record = useRef<string | null>(session.record);
  const recordMissing = useRef(false);

  const step = index === null ? null : STEPS[index];
  const last = index === STEPS.length - 1;

  /** Moves to a page and waits until the browser is there. */
  const visit = useCallback(
    async (path: string, alive: () => boolean) => {
      const here = () => decodeURI(window.location.pathname) === decodeURI(withBase(path));
      if (here()) return true;
      router.push(path);
      return until(here, ARRIVE_MS, alive);
    },
    [router],
  );

  /** Takes the tour to a step's page and waits for its target; false means skip it. */
  const prepare = useCallback(
    async (target: TourStep, alive: () => boolean) => {
      let path = target.page;
      if (path === "record") {
        if (!record.current) {
          if (recordMissing.current) return false;
          // The record to tour is the first row of the addresses list.
          if (!(await visit("/addresses", alive))) return false;
          const link = () => document.querySelector<HTMLAnchorElement>(`main a[href^="${withBase("/addresses/")}"]`);
          const found = await until(() => link() !== null, ARRIVE_MS, alive);
          const anchor = link()?.getAttribute("href")?.split("?")[0];
          const href = anchor ? withoutBase(anchor) : undefined;
          if (!found || !href) {
            if (alive()) recordMissing.current = true;
            return false;
          }
          record.current = href;
        }
        path = record.current;
      }
      if (!(await visit(path, alive))) return false;
      return target.target === null ? true : waitTarget(target.target, alive);
    },
    [visit],
  );

  const finish = useCallback(() => {
    run.current += 1;
    writeSaved(null);
    onClose();
  }, [onClose]);

  const leave = useCallback(() => {
    run.current += 1;
    writeSaved({ step: indexRef.current ?? session.start, record: record.current });
    onClose();
  }, [onClose, session.start]);

  /** Shows the first usable step from `from`, walking in `dir`; past the last step the tour ends. */
  const goTo = useCallback(
    async (from: number, dir: 1 | -1) => {
      const token = ++run.current;
      const alive = () => token === run.current;
      busyRef.current = true;
      setBusy(true);
      if (indexRef.current !== null && from >= 0 && from < STEPS.length && STEPS[from].page !== STEPS[indexRef.current].page) setBox(null);
      let i = from;
      while (i >= 0 && i < STEPS.length) {
        const ok = await prepare(STEPS[i], alive);
        if (!alive()) return;
        if (ok) {
          indexRef.current = i;
          setResumed(false);
          setIndex(i);
          writeSaved({ step: i, record: record.current });
          busyRef.current = false;
          setBusy(false);
          return;
        }
        i += dir;
      }
      busyRef.current = false;
      setBusy(false);
      if (dir === 1) finish();
    },
    [prepare, finish],
  );

  const step_ = useCallback(
    (to: number, dir: 1 | -1) => {
      if (busyRef.current || to < 0) return;
      if (to >= STEPS.length) return finish();
      void goTo(to, dir);
    },
    [goTo, finish],
  );

  // First step: wherever the tour was left, or the beginning.
  useEffect(() => {
    setMounted(true);
    void goTo(session.start, 1);
    return () => {
      run.current += 1;
    };
  }, [goTo, session.start]);

  // Bring each step's target into view before measuring it. Pinned shell parts never scroll.
  useLayoutEffect(() => {
    if (!step?.target) return;
    const el = findTarget(step.target);
    if (!el || isPinned(el)) return;
    const isPhone = window.innerWidth < PHONE;
    const r = el.getBoundingClientRect();
    const top = isPhone ? 72 : 80;
    const bottom = window.innerHeight - (isPhone ? (cardRef.current?.offsetHeight ?? 220) + 24 : 16);
    if (r.top >= top && r.bottom <= bottom) return;
    const behavior = reduce ? "auto" : "smooth";
    if (r.height > window.innerHeight * 0.8) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - top), behavior });
    else el.scrollIntoView({ block: "center", behavior });
  }, [step, reduce]);

  const measure = useCallback(() => {
    if (!step) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPhone = vw < PHONE;
    setPhone(isPhone);
    const c = cardRef.current;
    if (!step.target) {
      setBox(null);
      if (c && !isPhone) {
        const x = Math.round((vw - c.offsetWidth) / 2);
        const y = Math.round((vh - c.offsetHeight) / 2);
        setCard((prev) => (prev && prev.x === x && prev.y === y ? prev : { x, y }));
      }
      return;
    }
    const el = findTarget(step.target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const top = Math.max(r.top - PAD, 4);
    const bottom = Math.min(r.bottom + PAD, vh - 4);
    const next = { x: Math.max(r.left - PAD, 4), y: top, w: Math.min(r.width + PAD * 2, vw - 8), h: Math.max(bottom - top, 24) };
    setBox((prev) => (sameBox(prev, next) ? prev : next));
    if (!c) return;
    if (isPhone) {
      // The card docks to the bottom edge, or to the top when that covers less of the target.
      const underBottom = Math.max(0, next.y + next.h - (vh - 12 - c.offsetHeight));
      const underTop = Math.max(0, 12 + c.offsetHeight - next.y);
      setDockTop(underBottom > 0 && underTop < underBottom);
    } else {
      const { x, y } = placeCard(next, c.offsetWidth, c.offsetHeight, vw, vh);
      setCard((prev) => (prev && Math.abs(prev.x - x) < 0.5 && Math.abs(prev.y - y) < 0.5 ? prev : { x, y }));
    }
  }, [step]);

  // Follow the target: the panels re-render every few seconds from live data, and the page scrolls and resizes.
  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { capture: true, passive: true });
    const observer = new ResizeObserver(measure);
    const el = step?.target ? findTarget(step.target) : null;
    if (el) observer.observe(el);
    if (cardRef.current) observer.observe(cardRef.current);
    // A layout shift above the target moves it without resizing it.
    const timer = window.setInterval(measure, 400);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, { capture: true });
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [measure, step, mounted]);

  // Focus moves into the card on every step; Tab stays inside it.
  useEffect(() => {
    if (mounted && !busy) nextRef.current?.focus({ preventScroll: true });
  }, [index, mounted, busy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        leave();
      } else if (e.key === "ArrowRight" && indexRef.current !== null) {
        e.preventDefault();
        step_(indexRef.current + 1, 1);
      } else if (e.key === "ArrowLeft" && indexRef.current !== null) {
        e.preventDefault();
        step_(indexRef.current - 1, -1);
      } else if (e.key === "Tab" && cardRef.current) {
        const items = [...cardRef.current.querySelectorAll<HTMLElement>("button")];
        if (!items.length) return;
        const first = items[0];
        const lastItem = items[items.length - 1];
        if (!cardRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave, step_]);

  if (!mounted) return null;

  const text = step ? tx.steps[step.id as TourStepId] : null;

  return createPortal(
    <div className="fixed inset-0 z-[1100]">
      {/* Blocks the page while the tour runs. With a spotlight the dimming comes from its shadow; without one this layer dims. */}
      <div className={`absolute inset-0 transition-colors duration-200 ${box ? "bg-transparent" : "bg-ink/50"}`} aria-hidden="true" />
      {box && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 rounded-[var(--radius-md)] ring-2 ring-green"
          style={{ boxShadow: "0 0 0 200vmax color-mix(in srgb, var(--color-ink) 50%, transparent)" }}
          initial={false}
          animate={{ x: box.x, y: box.y, width: box.w, height: box.h }}
          transition={reduce ? { duration: 0 } : spring.ui}
        />
      )}
      {step && text && (
        <motion.div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          aria-busy={busy}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: phone || card ? 1 : 0, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          style={phone ? undefined : { left: card?.x ?? 12, top: card?.y ?? 12 }}
          className={`absolute max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain rounded-[var(--radius-md)] border border-line bg-paper p-4 text-ink shadow-[var(--shadow-float)] ${
            phone ? (dockTop ? "inset-x-3 top-[calc(12px+env(safe-area-inset-top))]" : "inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))]") : "w-[372px]"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-caption font-medium text-green-ink">{tx.sections[step.section]}</p>
            <div className="flex shrink-0 items-center gap-1">
              <p className="tnum text-caption text-ink-3">{fill(tx.ui.stepOf, { n: (index ?? 0) + 1, total: STEPS.length })}</p>
              <button
                type="button"
                onClick={leave}
                aria-label={tx.ui.close}
                className="-mr-1.5 -mt-1 grid size-8 place-items-center rounded-[var(--radius-sm)] text-ink-3 transition-[color,background-color,transform] duration-150 hover:bg-hover hover:text-ink active:scale-[0.92]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <span className="mt-2 flex h-1 gap-px" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s.id} className={`h-full flex-1 rounded-[var(--radius-hairline)] transition-colors duration-300 ${i <= (index ?? 0) ? "bg-green" : "bg-line"}`} />
            ))}
          </span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step.id} initial={{ opacity: 0, x: reduce ? 0 : 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduce ? 0 : -6 }} transition={{ duration: reduce ? 0 : 0.15 }}>
              <h2 id={titleId} className="mt-3 text-heading-xs text-ink">
                {text.title}
              </h2>
              <div id={bodyId} className="mt-1.5 text-body text-ink-2">
                <TourCopy text={text.body} />
              </div>
            </motion.div>
          </AnimatePresence>
          {resumed && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 text-caption text-ink-3">
              {tx.ui.resumed}
              <button type="button" onClick={() => step_(0, 1)} className="font-medium text-green-ink underline underline-offset-2 hover:text-ink">
                {tx.ui.startOver}
              </button>
            </p>
          )}
          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={leave} className="mr-auto rounded-[var(--radius-xs)] text-body text-ink-3 underline-offset-4 hover:text-ink hover:underline">
              {tx.ui.skip}
            </button>
            {index !== null && index > 0 && (
              <button type="button" aria-disabled={busy} onClick={() => step_(index - 1, -1)} className={buttonClass("secondary", "sm", busy ? "opacity-60" : "")}>
                {tx.ui.back}
              </button>
            )}
            <button ref={nextRef} type="button" aria-disabled={busy} onClick={() => index !== null && step_(index + 1, 1)} className={buttonClass("primary", "sm", busy ? "opacity-60" : "")}>
              {last ? tx.ui.done : tx.ui.next}
            </button>
          </div>
        </motion.div>
      )}
    </div>,
    document.body,
  );
}

/** Starts the tour. The row sits in the sidebar foot; the icon sits in the phone top bar. */
export function TourButton({ variant = "row" }: { variant?: "row" | "icon" }) {
  const { locale } = useI18n();
  const label = tourText[locale].ui.guide;
  const { open, running } = useTour();
  const folded = useRailFolded();
  if (variant === "icon") {
    return (
      <button
        type="button"
        data-tour="tour"
        onClick={open}
        aria-label={label}
        className="grid size-9 place-items-center rounded-[var(--radius-sm)] text-ink ring-1 ring-inset ring-line-2 active:scale-[0.94] lg:hidden"
      >
        <Compass className="size-5" aria-hidden="true" />
      </button>
    );
  }
  return (
    <Tooltip label={label} side="right" disabled={!folded} className="flex w-full">
      <button
        type="button"
        data-tour="tour"
        onClick={open}
        className={`group relative flex h-10 w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2 text-body-sm transition-colors duration-150 hover:bg-hover hover:text-ink ${running ? "font-medium text-ink" : "text-ink-2"}`}
      >
        <span aria-hidden="true" className="relative grid size-6 shrink-0 place-items-center">
          <Compass className="size-[18px] text-green" strokeWidth={running ? 2.25 : 2} />
        </span>
        <span className="truncate rail-folded:sr-only">{label}</span>
      </button>
    </Tooltip>
  );
}
