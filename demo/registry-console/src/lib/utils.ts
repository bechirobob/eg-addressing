import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know the project's named type sizes; otherwise it reads `text-body` as a
// colour and drops it when a later `text-ink` appears in the same class list.
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["caption", "body-sm", "body", "body-lg", "heading-xs", "heading-sm", "heading-md", "heading-lg", "heading-xl", "figure", "display", "lead"],
    },
  },
});

/** Joins class names and lets later Tailwind utilities override earlier ones (shadcn's `cn`). */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
