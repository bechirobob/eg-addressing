import type { ReactNode } from "react";
import { InfoTip } from "@/components/ui/tooltip";

/** Bordered white surface on the app canvas for a chart, list or table. `flush` drops the padding for panels split into padded sections. */
export function Panel({ children, className = "", tour, flush = false }: { children: ReactNode; className?: string; tour?: string; flush?: boolean }) {
  return (
    <div data-tour={tour} className={`min-w-0 rounded-[var(--radius-md)] border border-line bg-paper ${flush ? "" : "p-5 sm:p-6"} ${className}`}>
      {children}
    </div>
  );
}

/** Panel heading: a title that names the thing, an optional note with one fact, an optional action. */
export function PanelTitle({ title, note, info, infoLabel, action, as: Tag = "h2", id }: { title: ReactNode; note?: ReactNode; info?: string; infoLabel?: string; action?: ReactNode; as?: "h2" | "h3"; id?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Tag id={id} className="panel-title">
          {title}
          {info ? (
            <>
              {" "}
              <InfoTip label={infoLabel ?? String(title)}>{info}</InfoTip>
            </>
          ) : null}
        </Tag>
        {note ? <p className="panel-note">{note}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
