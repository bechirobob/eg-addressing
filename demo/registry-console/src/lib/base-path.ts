// The sub-path the console is served under, fixed at build time (for example "/dashboard" when it
// shares a host with the public site). Empty when the console owns the whole host.
// next/link, the router and redirects add it by themselves; fetch, img and window.location do not.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefixes a root-relative path for anything that bypasses the Next router. */
export function withBase(path: string): string {
  if (!BASE_PATH) return path;
  return path === "/" ? BASE_PATH : `${BASE_PATH}${path}`;
}

/** Removes the prefix from a path read back from the page, so it can go to the router again. */
export function withoutBase(path: string): string {
  if (!BASE_PATH || !path.startsWith(BASE_PATH)) return path;
  return path.slice(BASE_PATH.length) || "/";
}
