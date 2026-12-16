"use client";

// Whether the desktop sidebar is folded to its icon rail. The state is a data attribute on <html>,
// set before first paint by RAIL_SCRIPT (rail-script.ts), so the layout never flashes open and then folds; CSS reads
// it through the `rail-folded:` variant. The choice is kept in localStorage. With no stored choice
// the sidebar starts folded on screens narrower than 1280px, where the full sidebar would take the
// room the tables need.

import { useCallback, useEffect, useSyncExternalStore } from "react";

import { RAIL_KEY as KEY } from "./rail-script";

const EVENT = "console-rail-change";

function read(): boolean {
  return document.documentElement.dataset.rail === "folded";
}

function write(folded: boolean) {
  document.documentElement.dataset.rail = folded ? "folded" : "open";
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  // Another tab changed the stored choice: follow it.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY && e.newValue) write(e.newValue === "folded");
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Whether the sidebar is folded, for parts that only read it. */
export function useRailFolded() {
  return useSyncExternalStore(subscribe, read, () => false);
}

/** The rail state and a toggle, for the shell only: it also binds "[" and Cmd/Ctrl+B to the toggle. */
export function useRail() {
  const folded = useRailFolded();
  const toggle = useCallback(() => {
    const next = !read();
    write(next);
    try {
      localStorage.setItem(KEY, next ? "folded" : "open");
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this page only.
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || isTyping(e.target)) return;
      const bracket = e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey;
      const modB = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b";
      if (!bracket && !modB) return;
      if (!window.matchMedia("(min-width: 64rem)").matches) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return { folded, toggle };
}
