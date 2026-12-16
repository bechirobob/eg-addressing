import type { ReactNode } from "react";

/** Content column for every dashboard page. Fluid up to wide monitors, never edge to edge. */
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1680px] px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8 ${className}`}>{children}</div>;
}

/** Page title and lead. The aside holds one live fact about the page (a status tag) or its main control. */
export function PageHeader({ title, lead, aside, tour }: { title: string; lead?: ReactNode; aside?: ReactNode; tour?: string }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h1 className="text-heading-lg text-ink lg:text-heading-xl">{title}</h1>
        {lead ? <p className="mt-1.5 max-w-[64ch] text-body-lg text-ink-2">{lead}</p> : null}
      </div>
      {aside ? (
        <div data-tour={tour} className="shrink-0 sm:pt-1.5">
          {aside}
        </div>
      ) : null}
    </header>
  );
}
