import Link from "next/link";
import { DateText } from "@/components/registry/time";
import { Sep } from "@/components/ui/sep";
import type { Dict } from "@/i18n/en";
import { eventColour, eventTitle } from "@/lib/events";
import { vocab } from "@/lib/vocab";

export interface TimelineEvent {
  id: number;
  at: string;
  subjectKind: string;
  subjectRef: string;
  fromState: string | null;
  toState: string;
  decisionType: string | null;
  actorKind: string;
  actorName: string | null;
  href: string | null;
}

/** A vertical timeline of audit events, newest first: what happened, to what, by whom, when. */
export function EventList({ t, events, showRef = true }: { t: Dict; events: TimelineEvent[]; showRef?: boolean }) {
  return (
    <ol className="relative">
      {events.map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
          {i < events.length - 1 ? <span aria-hidden="true" className="absolute left-[4px] top-4 bottom-0 w-px bg-line" /> : null}
          <span aria-hidden="true" className="relative mt-1.5 size-[9px] shrink-0 rounded-full ring-2 ring-paper" style={{ background: eventColour(e) }} />
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-ink">
              {eventTitle(t, e)}
              {showRef ? (
                <>
                  {" "}
                  {e.href ? (
                    <Link href={e.href} className="font-mono text-[13px] font-normal text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                      {e.subjectRef}
                    </Link>
                  ) : (
                    <span className="font-mono text-[13px] font-normal text-ink-2">{e.subjectRef}</span>
                  )}
                </>
              ) : null}
            </p>
            <p className="text-caption text-ink-3">
              <DateText value={e.at} withTime />
              <Sep />
              {e.actorName ?? vocab(t, "actor", e.actorKind)}
              {e.decisionType ? (
                <>
                  <Sep />
                  {vocab(t, "decision", e.decisionType)}
                </>
              ) : null}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
