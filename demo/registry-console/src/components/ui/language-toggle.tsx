"use client";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { setLocale } from "@/i18n/actions";
import { useI18n } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";
import { spring } from "@/lib/motion";

export function LanguageToggle({ tone = "light", size = "md", className = "" }: { tone?: "light" | "dark"; size?: "sm" | "md"; className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const glider = useId();
  const dark = tone === "dark";

  return (
    <div
      role="radiogroup"
      aria-label={t.common.language}
      aria-busy={pending}
      className={`relative inline-flex ${size === "sm" ? "h-8" : "h-9"} items-center rounded-[var(--radius-sm)] p-0.5 ${dark ? "bg-white/10" : "bg-sheet ring-1 ring-line"} ${className}`}
    >
      {LOCALES.map((value) => {
        const active = value === locale;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={value === "en" ? t.common.english : t.common.spanish}
            onClick={() => {
              if (active) return;
              setLocale(value);
              startTransition(() => router.refresh());
            }}
            className={`relative z-0 ${size === "sm" ? "h-7 min-w-9 px-2" : "h-8 min-w-10 px-2.5"} rounded-[var(--radius-tag)] text-caption font-medium transition-colors duration-200 active:scale-95 ${
              active ? "text-ink" : dark ? "text-white/70 hover:text-white" : "text-ink-2 hover:text-ink"
            }`}
          >
            {active && (
              <motion.span
                layoutId={glider}
                transition={spring.ui}
                className={`absolute inset-0 -z-10 rounded-[var(--radius-tag)] ${dark ? "bg-paper" : "bg-paper shadow-[var(--shadow-press)] ring-1 ring-line"}`}
              />
            )}
            {value.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
