"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { I18nProvider } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/en";

export function Providers({ locale, t, children }: { locale: Locale; t: Dict; children: ReactNode }) {
  return (
    <I18nProvider locale={locale} t={t}>
      <MotionConfig reducedMotion="user">
        {children}
        <Toaster />
      </MotionConfig>
    </I18nProvider>
  );
}
