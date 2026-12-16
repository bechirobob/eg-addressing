import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { getDict } from "@/i18n/server";
import { withBase } from "@/lib/base-path";
import { RAIL_SCRIPT } from "@/lib/rail-script";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return {
    title: { default: `${t.common.product} · ${t.common.brand}`, template: `%s · ${t.common.brand}` },
    description: t.overview.lead,
    robots: { index: false, follow: false },
    icons: { icon: [{ url: withBase("/icon.png"), type: "image/png", sizes: "64x64" }], apple: withBase("/apple-icon.png") },
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getDict();
  return (
    // The rail script sets data-rail on <html> before React hydrates, hence suppressHydrationWarning.
    <html lang={locale} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RAIL_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[var(--radius-sm)] focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
          {t.common.skipToContent}
        </a>
        <Providers locale={locale} t={t}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
