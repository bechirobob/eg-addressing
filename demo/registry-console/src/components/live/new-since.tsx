"use client";

import { RotateCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLive } from "@/components/live/live-provider";
import { useI18n } from "@/i18n/client";
import { fill, formatNumber } from "@/i18n/config";
import { spring } from "@/lib/motion";

/** Counts events newer than the newest one on the page and offers to bring them in. */
export function NewSince({ after }: { after: number }) {
  const { t, locale } = useI18n();
  const { events } = useLive();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const fresh = events.filter((e) => e.id > after).length;
  return (
    <AnimatePresence>
      {fresh > 0 ? (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={spring.ui}
          onClick={() => startTransition(() => router.refresh())}
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] bg-sheet px-3 text-body font-medium text-ink-2 transition-colors hover:bg-ink/10"
        >
          <RotateCw className={`size-3.5 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
          {fill(t.common.newSinceOpen, { n: formatNumber(locale, fresh) })}
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}
