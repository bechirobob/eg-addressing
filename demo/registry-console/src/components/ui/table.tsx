// shadcn/ui Table on the console's tokens: hairline rows, a light hover wash, caption-size
// headings in weight 500, tabular figures. Tables are built to fit the width at which ListOrTable
// shows them (two-line cells instead of extra columns, wrapping text); the sideways scroll on the
// wrapper is only a last resort for very long words. Cells align to the top so a one-line cell
// sits on the first line of its two-line neighbours. `relative` keeps screen-reader-only text
// inside the wrapper from widening the page. A scroll box clips on every side, so the wrapper
// reaches 8px past the table on both sides and pads back in: a tag nested in the first column
// hangs into that gutter instead of losing its left padding.
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// `tall` is for long paged tables: the box gets a height cap and scrolls inside itself so the
// header row can stay pinned (a sticky header cannot escape an overflow-x scroller).
const TALL = "max-h-[min(75vh,52rem)] overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-[1] [&_thead_th]:bg-paper [&_thead_th]:shadow-[inset_0_-1px_0_var(--color-line)]";

function Table({ className, wrapperClassName, tall = false, ...props }: ComponentProps<"table"> & { wrapperClassName?: string; tall?: boolean }) {
  return (
    <div data-slot="table-container" className={cn("relative -mx-2 overflow-x-auto px-2", tall && TALL, wrapperClassName)}>
      <table data-slot="table" className={cn("w-full caption-bottom text-body", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b [&_tr]:border-line", className)} {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("tnum [&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("border-b border-line/70 transition-colors duration-100 hover:bg-hover data-[state=selected]:bg-hover", className)} {...props} />;
}

function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th data-slot="table-head" scope="col" className={cn("h-9 whitespace-nowrap px-3 text-left align-middle text-caption font-medium text-ink-3 first:pl-0 last:pr-0", className)} {...props} />;
}

function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn("px-3 py-2.5 align-top first:pl-0 last:pr-0", className)} {...props} />;
}

function TableCaption({ className, ...props }: ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn("mt-3 text-caption text-ink-3", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption };
