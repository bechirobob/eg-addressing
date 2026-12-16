"use client";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { micro, spring } from "@/lib/motion";
import { dismissToast, toastStore, type ToastItem, type ToastTone } from "@/lib/toast";

const DESKTOP = "(min-width: 640px)";
const SWIPE_DISTANCE = 45;
const SWIPE_VELOCITY = 110;

function useDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESKTOP);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

function usePageHidden() {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener("visibilitychange", onChange);
      return () => document.removeEventListener("visibilitychange", onChange);
    },
    () => document.hidden,
    () => false,
  );
}

const MARK: Record<ToastTone, string> = {
  success: "bg-ink text-paper",
  error: "bg-route text-paper",
  warning: "bg-warn text-ink",
  info: "bg-ink-2 text-paper",
};

/** Small square status mark; the success tick draws itself in. */
function ToneMark({ tone }: { tone: ToastTone }) {
  return (
    <span aria-hidden="true" className={`mt-px grid size-5 shrink-0 place-items-center rounded-[var(--radius-tag)] ${MARK[tone]}`}>
      <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {tone === "success" ? (
          <motion.path d="M5 10.5 8.5 14 15 6.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ ...micro.check, delay: 0.08 }} />
        ) : tone === "info" ? (
          <path d="M10 9v5M10 6h.01" />
        ) : (
          <path d="M10 5.5v5.5M10 14.5h.01" />
        )}
      </svg>
    </span>
  );
}

function ToastCard({ item, fromY }: { item: ToastItem; fromY: number }) {
  const { t } = useI18n();
  const hidden = usePageHidden();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [swipe, setSwipe] = useState(0);
  const remaining = useRef(item.duration);
  const paused = hovered || focused || hidden;

  // Auto-dismiss, paused while the pointer or focus is on the toast or the tab is hidden.
  useEffect(() => {
    if (paused || swipe) return;
    const started = Date.now();
    const timer = window.setTimeout(() => dismissToast(item.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [paused, swipe, item.id]);

  useEffect(() => {
    if (swipe) dismissToast(item.id);
  }, [swipe, item.id]);

  return (
    <motion.li
      layout
      role={item.tone === "error" ? "alert" : "status"}
      initial={{ opacity: 0, y: fromY, scale: 0.97, filter: "blur(2px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: micro.toastIn }}
      exit={
        swipe
          ? { opacity: 0, x: swipe * 380, transition: { duration: 0.2, ease: "easeOut" } }
          : { opacity: 0, y: fromY, scale: 0.97, filter: "blur(2px)", transition: micro.toastOut }
      }
      transition={{ layout: spring.ui }}
      drag="x"
      dragSnapToOrigin
      dragElastic={0.5}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) >= SWIPE_DISTANCE || Math.abs(info.velocity.x) >= SWIPE_VELOCITY) setSwipe(info.offset.x < 0 ? -1 : 1);
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="pointer-events-auto flex w-full touch-pan-y select-none items-start gap-3 rounded-[var(--radius-toast)] border border-line bg-paper py-3 pl-3.5 pr-2 text-ink shadow-[var(--shadow-float)]"
    >
      <ToneMark tone={item.tone} />
      <div className="min-w-0 flex-1 py-px">
        <p className="text-body font-medium">{item.title}</p>
        {item.description ? <p className="mt-0.5 text-caption text-ink-2">{item.description}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(item.id)}
        aria-label={t.common.dismiss}
        className="grid size-6 shrink-0 place-items-center rounded-[var(--radius-tag)] text-ink-3 transition-[color,background-color,transform] duration-150 hover:bg-hover hover:text-ink active:scale-[0.92]"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </motion.li>
  );
}

/**
 * Notices for finished actions. Bottom right on wide screens, top of the screen on phones so
 * the field app's bottom bar and the tab bar stay clear. Swipe sideways to dismiss.
 */
export function Toaster() {
  const { t } = useI18n();
  const items = useSyncExternalStore(toastStore.subscribe, toastStore.snapshot, toastStore.serverSnapshot);
  const desktop = useDesktop();
  const fromY = desktop ? micro.toastDistance : -micro.toastDistance;
  return (
    <section
      aria-label={t.common.notifications}
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[60] flex justify-center px-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:px-0"
    >
      <ol className="flex w-full max-w-[420px] flex-col-reverse gap-2 sm:w-[356px] sm:flex-col">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <ToastCard key={item.id} item={item} fromY={fromY} />
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}
