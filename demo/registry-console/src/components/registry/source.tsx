// Where a record came from, shown the same way on every screen: one icon in one colour per source,
// beside the source's name. The colours are the stage colours, so they keep their meaning: blue
// for residents (requests), teal for the field, green for the registry office, magenta for the GIS
// team, ink for imports and government, grey for system sources. The icon shape tells sources apart
// for anyone who cannot rely on colour, and the name is always written out.

import {
  BadgeCheck,
  Building2,
  Cpu,
  FileInput,
  Footprints,
  GraduationCap,
  Landmark,
  Layers,
  MapPinPlus,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

const MARKS: Record<string, { icon: LucideIcon; colour: string }> = {
  "citizen-submitted": { icon: UserRound, colour: "text-blue" },
  "unverified-field": { icon: Footprints, colour: "text-teal-ink" },
  "verified-field": { icon: BadgeCheck, colour: "text-teal-ink" },
  "registry-authority": { icon: Landmark, colour: "text-green" },
  "gis-data-authority": { icon: Layers, colour: "text-magenta" },
  "imported-provisional": { icon: FileInput, colour: "text-ink" },
  "official-government": { icon: Building2, colour: "text-ink" },
  "derived-system": { icon: Cpu, colour: "text-ink-3" },
  "external-map-suggestion": { icon: MapPinPlus, colour: "text-ink-3" },
  "fixture-training": { icon: GraduationCap, colour: "text-ink-3" },
};

const FALLBACK = { icon: Cpu, colour: "text-ink-3" };

/** The source's icon in its colour, then its name. */
export function SourceMark({ source, label, className = "" }: { source: string; label: string; className?: string }) {
  const { icon: Icon, colour } = MARKS[source] ?? FALLBACK;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <Icon className={`size-4 shrink-0 ${colour}`} strokeWidth={2.25} aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}

export interface SourceKeyItem {
  source: string;
  label: string;
  count: string;
}

/**
 * The key above a table: every source with its mark and how many rows it sent under the current
 * filters. Each entry is also the filter for that source; choosing the active one clears it.
 */
export function SourceKey({
  label,
  clearLabel,
  path,
  params,
  active,
  items,
  tour,
}: {
  label: string;
  clearLabel: string;
  path: string;
  params: Record<string, string | undefined>;
  active: string | null;
  items: SourceKeyItem[];
  tour?: string;
}) {
  const href = (source: string | null) => {
    const next = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
    next.delete("page");
    if (source) next.set("source", source);
    else next.delete("source");
    const qs = next.toString();
    return qs ? `${path}?${qs}` : path;
  };
  return (
    <nav aria-label={label} data-tour={tour} className="flex flex-wrap items-center gap-x-1 gap-y-1.5">
      <span className="mr-1.5 text-caption font-medium text-ink-3">{label}</span>
      {items.map((item) => {
        const on = item.source === active;
        return (
          <Link
            key={item.source}
            href={href(on ? null : item.source)}
            scroll={false}
            replace
            aria-current={on ? "true" : undefined}
            title={on ? clearLabel : undefined}
            className={`inline-flex h-9 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-body-sm transition-colors duration-150 ${
              on ? "bg-sheet font-medium text-ink ring-1 ring-inset ring-ink-3" : active ? "text-ink-3 hover:bg-hover hover:text-ink" : "text-ink-2 hover:bg-hover hover:text-ink"
            }`}
          >
            <SourceMark source={item.source} label={item.label} />
            <span className="tabular-nums text-ink-3">{item.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}
