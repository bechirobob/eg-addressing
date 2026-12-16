import type { LiveEvent } from "@/components/live/live-provider";
import { Arrivals } from "@/components/board/arrivals";
import { BoardData } from "@/components/board/board-data";
import { Departures } from "@/components/board/departures";
import { Flow } from "@/components/board/flow";
import { Gates } from "@/components/board/gates";
import { Gauges } from "@/components/board/gauges";
import { LedMap } from "@/components/board/led-map";
import { RegisterLine } from "@/components/board/register-line";
import { RightNow } from "@/components/board/right-now";
import { Statistics } from "@/components/board/statistics";
import { Page, PageHeader } from "@/components/ui/page";
import { getDict } from "@/i18n/server";
import { dailyStats, gateStrips, intakeFlow, ledCells, provincePace, provinceShapes, registerLine, serviceGauges } from "@/lib/data/board";
import { events, liveCounts } from "@/lib/data/live";
import { medianDaysToAddress, queues } from "@/lib/data/overview";

export const dynamic = "force-dynamic";

/** One cell of the overview grid; the panel inside stretches to the row's height. */
const CELL = "grid min-w-0";

export default async function OverviewPage() {
  const [{ t }, counts, pace, strips, queueRows, line, cells, shapes, flow, recent, medianDays, stats, gauges] = await Promise.all([
    getDict(),
    liveCounts(),
    provincePace(),
    gateStrips(),
    queues(),
    registerLine(),
    ledCells(),
    provinceShapes(),
    intakeFlow(),
    events("true", [], 12, "desc"),
    medianDaysToAddress(),
    dailyStats(),
    serviceGauges(),
  ]);
  const initialEvents: LiveEvent[] = recent.map(({ detail: _detail, actorId: _actorId, districtCode: _districtCode, ...event }) => event);

  return (
    <BoardData initial={{ now: new Date().toISOString(), pace, strips, queues: queueRows, stats, gauges }}>
      <Page>
        <PageHeader title={t.overview.title} lead={t.overview.lead} />
        <div className="mt-5 grid gap-5 xl:grid-cols-12">
          <div className={`${CELL} xl:col-span-8`}>
            <Statistics />
          </div>
          <div className={`${CELL} xl:col-span-4`}>
            <RightNow initial={counts} medianDays={medianDays} />
          </div>
          <div className={`${CELL} xl:col-span-12`}>
            <Gauges />
          </div>
          <div className={`${CELL} xl:col-span-8`}>
            <RegisterLine days={line} />
          </div>
          <div className={`${CELL} xl:col-span-4`}>
            <Arrivals initial={initialEvents} />
          </div>
          <div className={`${CELL} xl:col-span-8`}>
            <Departures />
          </div>
          <div className={`${CELL} xl:col-span-4`}>
            <LedMap cells={cells} shapes={shapes} />
          </div>
          <div className={`${CELL} xl:col-span-7`}>
            <Gates />
          </div>
          <div className={`${CELL} xl:col-span-5`}>
            <Flow links={flow} />
          </div>
        </div>
      </Page>
    </BoardData>
  );
}
