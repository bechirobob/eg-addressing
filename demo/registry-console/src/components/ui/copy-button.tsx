"use client";
import { Check, Copy } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { micro } from "@/lib/motion";
import { toast } from "@/lib/toast";

const shown = { opacity: 1, scale: 1, filter: "blur(0px)" };
const gone = { opacity: 0, scale: 0.25, filter: "blur(2px)" };

/** Copies a value; the icon swaps to a tick for a moment and a toast confirms it. */
export function CopyButton({ value, className = "" }: { value: string; className?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast({ tone: "success", title: t.common.copied, description: value });
    } catch {
      toast({ tone: "error", title: t.common.copyFailed });
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`${t.common.copyCode} ${value}`}
      className={`inline-grid size-8 shrink-0 place-items-center rounded-[var(--radius-sm)] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-hover hover:text-ink active:scale-[0.92] ${className}`}
    >
      <motion.span className="col-start-1 row-start-1" initial={false} animate={copied ? gone : shown} transition={micro.iconSwap} aria-hidden="true">
        <Copy className="size-4" />
      </motion.span>
      <motion.span className="col-start-1 row-start-1 text-ink" initial={false} animate={copied ? shown : gone} transition={micro.iconSwap} aria-hidden="true">
        <Check className="size-4" strokeWidth={2.5} />
      </motion.span>
    </button>
  );
}
