"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { RAMP, REGISTER, REQUEST, VISIT } from "./palette";

function Dot({ fill, ring }: { fill: string; ring: string }) {
  return <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: fill, boxShadow: `inset 0 0 0 1.5px ${ring}` }} />;
}

function Item({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      {swatch}
      <span>{label}</span>
    </li>
  );
}

/** What the colours mean. The point keys show only where the map draws points. */
export function MapLegend({ points = false, className = "", tour }: { points?: boolean; className?: string; tour?: string }) {
  const { t } = useI18n();
  const l = t.map.legend;
  return (
    <ul data-tour={tour} className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-caption text-ink-2 ${className}`}>
      <li className="flex items-center gap-1.5">
        <span>{l.fewer}</span>
        <span aria-hidden="true" className="flex">
          {RAMP.map((c) => (
            <span key={c} className="h-2.5 w-4" style={{ background: c }} />
          ))}
        </span>
        <span>{l.more}</span>
      </li>
      {points ? (
        <>
          <Item swatch={<Dot fill={REGISTER} ring={REGISTER} />} label={l.public} />
          <Item swatch={<Dot fill="#ffffff" ring={REGISTER} />} label={l.reserved} />
          <Item swatch={<Dot fill={REQUEST} ring={REQUEST} />} label={l.request} />
          <Item swatch={<Dot fill={VISIT} ring={VISIT} />} label={l.visit} />
          <Item swatch={<span aria-hidden="true" className="inline-block h-2.5 w-3.5 border border-ink bg-ink/10" />} label={l.registered} />
          <Item swatch={<span aria-hidden="true" className="inline-block h-2.5 w-3.5 border border-ink/35 bg-ink/5" />} label={l.unregistered} />
        </>
      ) : null}
    </ul>
  );
}
