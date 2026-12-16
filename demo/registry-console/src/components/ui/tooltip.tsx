"use client";
import { AnimatePresence, motion } from "motion/react";
import { Info } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const GAP = 8;
const EDGE = 8;
const OPEN_DELAY = 120;

type Side = "top" | "bottom" | "right";

/**
 * Shared behaviour for tooltips: hover with a short delay on fine pointers, focus for keyboards,
 * tap to toggle on touch, Escape and outside taps to close. The bubble is portalled and placed
 * with fixed coordinates so panels with overflow never clip it; it flips below when there is no
 * room above and is clamped inside the viewport.
 */
function useTip(prefer: "auto" | "right" = "auto") {
  const anchor = useRef<HTMLElement | null>(null);
  const bubble = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number; side: Side } | null>(null);

  const show = useCallback((delay = OPEN_DELAY) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  }, []);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);

  const place = useCallback(() => {
    const a = anchor.current?.getBoundingClientRect();
    const b = bubble.current?.getBoundingClientRect();
    if (!a || !b) return;
    if (prefer === "right" && a.right + GAP + b.width < window.innerWidth - EDGE) {
      setPos({ x: a.right + GAP, y: Math.max(EDGE, a.top + a.height / 2 - b.height / 2), side: "right" });
      return;
    }
    const side: Side = a.top - b.height - GAP < EDGE ? "bottom" : "top";
    const y = side === "top" ? a.top - b.height - GAP : a.bottom + GAP;
    const x = Math.min(Math.max(a.left + a.width / 2 - b.width / 2, EDGE), window.innerWidth - b.width - EDGE);
    setPos({ x, y, side });
  }, [prefer]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!anchor.current?.contains(target) && !bubble.current?.contains(target)) hide();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, place, hide]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handlers = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && show(),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && hide(),
    onFocus: () => show(0),
    onBlur: hide,
  };

  return { anchor, bubble, open, setOpen, pos, handlers, hide };
}

function Bubble({ id, open, pos, bubbleRef, hidden, children }: { id?: string; open: boolean; pos: { x: number; y: number; side: Side } | null; bubbleRef: React.RefObject<HTMLDivElement | null>; hidden?: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={bubbleRef}
          id={id}
          role="tooltip"
          aria-hidden={hidden || undefined}
          initial={{ opacity: 0, y: pos?.side === "bottom" ? -4 : pos?.side === "right" ? 0 : 4, x: pos?.side === "right" ? -4 : 0 }}
          animate={{ opacity: pos ? 1 : 0, y: 0, x: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999 }}
          className="pointer-events-auto fixed z-[70] max-w-[min(280px,calc(100vw-16px))] rounded-[var(--radius-sm)] bg-ink px-3 py-2 text-caption text-paper shadow-[var(--shadow-float)]"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/**
 * A visual label for an icon control that already has an accessible name. The bubble is hidden
 * from assistive technology so the name is not read twice.
 */
export function Tooltip({ label, children, className = "", side = "auto", disabled = false }: { label: string; children: ReactNode; className?: string; side?: "auto" | "right"; disabled?: boolean }) {
  const { anchor, bubble, open, pos, handlers } = useTip(side);
  return (
    <span ref={(el) => void (anchor.current = el)} className={`inline-flex ${className}`} {...handlers}>
      {children}
      <Bubble open={open && !disabled} pos={pos} bubbleRef={bubble} hidden>
        {label}
      </Bubble>
    </span>
  );
}

/**
 * A small "i" button beside a term that explains it. The explanation is tied to the button with
 * aria-describedby, so screen readers hear it on focus; touch users tap to open and close it.
 */
export function InfoTip({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  const id = useId();
  const { anchor, bubble, open, setOpen, pos, handlers } = useTip();
  return (
    <>
      <button
        ref={(el) => void (anchor.current = el)}
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        {...handlers}
        className={`relative inline-grid size-[18px] shrink-0 place-items-center rounded-[var(--radius-tag)] align-[-3px] text-ink-3 transition-[color,background-color] duration-150 before:absolute before:-inset-[13px] before:content-[''] hover:bg-hover hover:text-ink aria-expanded:bg-sheet aria-expanded:text-ink lg:before:-inset-1.5 ${className}`}
      >
        <Info className="size-3.5" strokeWidth={2} aria-hidden="true" />
      </button>
      <Bubble id={id} open={open} pos={pos} bubbleRef={bubble}>
        {children}
      </Bubble>
    </>
  );
}
