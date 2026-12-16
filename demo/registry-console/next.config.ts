import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Production only: the dev server's hot reload needs eval. Inline scripts stay allowed because the
// App Router streams its payload in inline scripts; map tiles are the one outside image source.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

if (process.env.NODE_ENV === "production") securityHeaders.push({ key: "Content-Security-Policy", value: contentSecurityPolicy });

const nextConfig: NextConfig = {
  output: "standalone",
  // Set NEXT_PUBLIC_BASE_PATH at build time to serve the console under a sub-path of a shared host.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  poweredByHeader: false,
  // The idle dev badge sat on the language switch and the toasts; build errors still show.
  devIndicators: false,
  serverExternalPackages: ["pg"],
  // The repository root carries the agent instructions; the dev server must not write its own.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
