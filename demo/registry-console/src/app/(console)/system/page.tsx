import { LivePulse } from "@/components/live/live-pulse";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { BarList, StatStrip } from "@/components/ui/progress";
import { fill, formatDate, formatNumber, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { systemStatus } from "@/lib/data/system";

export const dynamic = "force-dynamic";

function bytes(locale: Locale, n: number): string {
  if (n >= 1e9) return `${formatNumber(locale, n / 1e9, { maximumFractionDigits: 1 })} GB`;
  if (n >= 1e6) return `${formatNumber(locale, n / 1e6, { maximumFractionDigits: 0 })} MB`;
  return `${formatNumber(locale, Math.max(1, Math.round(n / 1e3)))} kB`;
}

export default async function SystemPage() {
  const [{ t, locale }, s] = await Promise.all([getDict(), systemStatus()]);
  const y = t.system;
  const parts = [
    { name: y.parts.database, note: fill(y.parts.databaseNote, { pg: s.pg, postgis: s.postgis }), live: false },
    { name: y.parts.simulator, note: y.parts.simulatorNote, live: true },
    { name: y.parts.console, note: y.parts.consoleNote, live: false },
    { name: y.parts.tiles, note: y.parts.tilesNote, live: false },
  ];

  return (
    <Page>
      <PageHeader title={y.title} lead={y.lead} />
      <Panel tour="system-figures" className="mt-6">
        <PanelTitle title={y.database.title} note={y.database.note} />
        <StatStrip
          className="mt-4"
          items={[
            { key: "size", label: y.database.size, value: bytes(locale, s.bytes) },
            { key: "events", label: y.database.events, value: formatNumber(locale, s.events) },
            { key: "speed", label: y.database.speed, value: formatNumber(locale, s.perMinute, { maximumFractionDigits: 1 }), note: y.database.speedNote },
          ]}
        />
      </Panel>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel tour="system-parts">
          <PanelTitle title={y.parts.title} />
          <ul className="mt-3 divide-y divide-line/70">
            {parts.map((p) => (
              <li key={p.name} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-body font-medium text-ink">{p.name}</p>
                  <p className="text-body text-ink-2">{p.note}</p>
                  {p.live && s.heartbeat ? (
                    <p className="mt-0.5 text-caption text-ink-3">
                      {y.parts.lastTick.split("{time}")[0]}
                      <TimeAgo value={s.heartbeat} />
                    </p>
                  ) : null}
                </div>
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-caption font-medium text-ink">
                  {p.live ? <LivePulse /> : <span aria-hidden="true" className="size-2 rounded-full bg-ink" />}
                  {y.parts.running}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel tour="system-sources">
          <PanelTitle title={y.sources.title} />
          <ul className="mt-3 divide-y divide-line/70">
            <li className="py-3">
              <p className="text-body font-medium text-ink">{y.sources.osm}</p>
              <p className="text-body text-ink-2">{y.sources.osmNote}</p>
            </li>
            <li className="py-3">
              <p className="text-body font-medium text-ink">{y.sources.reference}</p>
              <p className="text-body text-ink-2">{s.reference ? fill(y.sources.referenceNote, { id: s.reference.id, version: s.reference.version }) : "–"}</p>
            </li>
            <li className="py-3">
              <p className="text-body font-medium text-ink">{y.sources.simulated}</p>
              <p className="text-body text-ink-2">{fill(y.sources.simulatedNote, { date: s.pilotStart ? formatDate(locale, s.pilotStart, { day: "numeric", month: "long", year: "numeric" }) : "–" })}</p>
            </li>
          </ul>
        </Panel>
      </div>

      <Panel tour="system-tables" className="mt-5">
        <PanelTitle title={y.tables.title} note={y.tables.note} />
        <div className="mt-4">
          <BarList
            mono
            fill="bg-line"
            format={(v) => bytes(locale, v)}
            rows={[...s.tables]
              .sort((a, b) => b.bytes - a.bytes)
              .map((row) => ({ key: row.name, label: row.name, value: row.bytes, aside: fill(y.tables.rowCount, { n: formatNumber(locale, row.rows) }) }))}
          />
        </div>
      </Panel>
    </Page>
  );
}
