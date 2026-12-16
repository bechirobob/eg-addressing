"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * Whether the visitor asks for reduced motion. The server and the hydrating render both answer
 * false, so markup that depends on it hydrates without a mismatch; the real answer arrives in the
 * render straight after hydration, and on every later mount. Motion elements whose `initial`
 * depends on it carry a key that includes it, so they remount finished when the answer flips.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
