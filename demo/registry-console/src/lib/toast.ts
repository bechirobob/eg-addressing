"use client";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  duration: number;
}

const MAX_VISIBLE = 3;
const EMPTY: ToastItem[] = [];
let items: ToastItem[] = EMPTY;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Shows a short notice. Errors stay longer because people need time to read what went wrong. */
export function toast(input: { tone?: ToastTone; title: string; description?: string; duration?: number }) {
  const tone = input.tone ?? "success";
  const item: ToastItem = { id: ++seq, tone, title: input.title, description: input.description, duration: input.duration ?? (tone === "error" ? 7000 : 4000) };
  items = [...items, item].slice(-MAX_VISIBLE);
  emit();
  return item.id;
}

export function dismissToast(id: number) {
  items = items.filter((item) => item.id !== id);
  emit();
}

export const toastStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  snapshot: () => items,
  serverSnapshot: () => EMPTY,
};
