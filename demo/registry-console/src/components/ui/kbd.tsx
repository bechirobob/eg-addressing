import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A key cap for keyboard shortcuts. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-line bg-sheet px-1 font-sans text-[11px] font-medium leading-none text-ink-2",
        className,
      )}
      {...props}
    />
  );
}
