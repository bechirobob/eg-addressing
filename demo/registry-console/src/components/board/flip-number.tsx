"use client";

// A number that changes the way a departure board does: only the characters that changed move,
// the new one dropping in from above as the old one falls away. Characters are keyed by their
// place from the right, so 38,645 -> 38,646 turns one character, not six.

import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const FLAP = { duration: 0.42, ease: [0.16, 1, 0.3, 1] as const };

export function FlipText({ text, className = "" }: { text: string; className?: string }) {
  const reduced = useReducedMotion();
  const chars = [...text];
  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      <span className="sr-only">{text}</span>
      {chars.map((ch, i) => {
        const place = chars.length - i;
        return (
          <span key={place} aria-hidden="true" className="relative inline-flex overflow-hidden" style={{ height: "1lh" }}>
            {reduced ? (
              <span>{ch}</span>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={ch} initial={{ y: "-100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={FLAP} className="inline-block whitespace-pre">
                  {ch}
                </motion.span>
              </AnimatePresence>
            )}
          </span>
        );
      })}
    </span>
  );
}
