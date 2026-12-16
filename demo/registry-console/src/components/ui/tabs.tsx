"use client";

// shadcn/ui Tabs (Radix Tabs), restyled to the census tokens. "segmented" is a grey track with a
// white active segment; "line" underlines the active tab. Small corners only, never pills.
import { Tabs as TabsPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-3", className)} {...props} />;
}

function TabsList({ className, variant = "segmented", ...props }: ComponentProps<typeof TabsPrimitive.List> & { variant?: "segmented" | "line" }) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        "group/tabs-list inline-flex w-fit max-w-full items-center overflow-x-auto",
        variant === "segmented" && "h-8 gap-0.5 rounded-[var(--radius-sm)] bg-sheet p-0.5 ring-1 ring-line",
        variant === "line" && "h-9 gap-4 border-b border-line",
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap text-body text-ink-2 transition-[color,background-color,box-shadow] duration-150 hover:text-ink disabled:pointer-events-none disabled:opacity-50",
        "group-data-[variant=segmented]/tabs-list:h-7 group-data-[variant=segmented]/tabs-list:rounded-[var(--radius-tag)] group-data-[variant=segmented]/tabs-list:px-2.5",
        "group-data-[variant=segmented]/tabs-list:data-[state=active]:bg-paper group-data-[variant=segmented]/tabs-list:data-[state=active]:font-medium group-data-[variant=segmented]/tabs-list:data-[state=active]:text-ink group-data-[variant=segmented]/tabs-list:data-[state=active]:shadow-[0_1px_2px_rgb(13_13_13/0.08)]",
        "group-data-[variant=line]/tabs-list:h-9 group-data-[variant=line]/tabs-list:data-[state=active]:font-medium group-data-[variant=line]/tabs-list:data-[state=active]:text-ink",
        "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-ink after:opacity-0 after:transition-opacity group-data-[variant=line]/tabs-list:data-[state=active]:after:opacity-100",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("min-w-0 outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
