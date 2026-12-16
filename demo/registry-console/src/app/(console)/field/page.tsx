import { countText, Pager } from "@/components/registry/pager";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { HourColumns, StageBars } from "@/components/ui/progress";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { VisitTable } from "@/components/registry/visit-table";
import { ViewAll } from "@/components/ui/view-all";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Meter } from "@/components/ui/tone";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { flatParams, pageParam } from "@/lib/data/sql";
import { fieldToday } from "@/lib/data/work";
import { sizeParam } from "@/lib/paging";

export const dynamic = "force-dynamic";

export default async function FieldPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const agentsSize = sizeParam(sp.asize);
  const [{ t, locale }, data] = await Promise.all([getDict(), fieldToday(pageParam(sp.agents), agentsSize)]);
  const f = t.field;
  const n = (v: number) => formatNumber(locale, v);
  const open = data.figures.assigned + data.figures.onSite + data.figures.review + data.figures.recapture;
  // Pace against the same stretch of yesterday, and the average per hour since midnight.
  const gap = data.figures.captured - data.figures.yesterday;
  const perHour = data.figures.captured / Math.max(1, data.elapsedHours);

  return (
    <Page>
      <PageHeader title={f.title} lead={f.lead} />
      <Panel tour="field-figures" flush className="mt-6">
        <div className="grid divide-y divide-line xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:divide-x xl:divide-y-0">
          <section aria-labelledby="field-open" className="min-w-0 p-5 sm:p-6">
            <PanelTitle id="field-open" title={f.pipeline.title} note={f.pipeline.note} action={<p className="tnum text-[22px]/7 font-semibold text-ink">{n(open)}</p>} />
            <div className="mt-5">
              <StageBars
                format={n}
                share={(v) => formatShare(locale, v)}
                stages={[
                  { key: "assigned", label: f.pipeline.assigned, value: data.figures.assigned, fill: "bg-slate-light" },
                  { key: "on-site", label: f.pipeline.onSite, value: data.figures.onSite, fill: "bg-teal" },
                  { key: "review", label: f.pipeline.review, value: data.figures.review, fill: "bg-magenta" },
                  { key: "recapture", label: f.pipeline.recapture, value: data.figures.recapture, fill: "bg-route", tone: data.figures.recapture ? "text-route-ink" : undefined },
                ]}
              />
            </div>
          </section>
          <section aria-labelledby="field-pace" className="min-w-0 p-5 sm:p-6">
            <PanelTitle id="field-pace" title={f.pace.title} note={f.pace.note} />
            <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="tnum text-[30px]/9 font-semibold tracking-[-0.02em] text-ink">{n(data.figures.captured)}</p>
              <p className={`text-body ${gap > 0 ? "text-green-ink" : gap < 0 ? "text-route-ink" : "text-ink-2"}`}>{gap > 0 ? fill(f.pace.ahead, { n: n(gap) }) : gap < 0 ? fill(f.pace.behind, { n: n(-gap) }) : f.pace.level}</p>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-caption text-ink-2">
              <p className="tnum">{fill(f.pace.perHour, { n: formatNumber(locale, perHour, { maximumFractionDigits: 1 }) })}</p>
              <p className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-2 rounded-[1px] bg-ink" />
                {f.pace.underWay}
              </p>
            </div>
            <div className="mt-4">
              <HourColumns counts={data.hours} now={data.hourNow} fill="bg-teal" label={(hour, count) => fill(f.pace.column, { hour: String(hour).padStart(2, "0"), n: n(count) })} />
            </div>
          </section>
        </div>
      </Panel>

      <Panel tour="field-agents" className="mt-5">
        <PanelTitle title={f.agents.title} note={f.agents.note} />
        <ListOrTable className="mt-3">
          <RowList
            items={data.agents.map((a) => ({
              key: String(a.id),
              href: null,
              primary: a.name,
              secondary: a.district,
              tertiary: `${f.agents.open}: ${n(a.open)} · ${f.agents.today}: ${n(a.today)}${a.passRate === null ? "" : ` · ${formatShare(locale, a.passRate)}`}`,
            }))}
          />
          <Table wrapperClassName={SWITCH["3xl"].table}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{f.agents.name}</TableHead>
                <TableHead className="text-right">{f.agents.open}</TableHead>
                <TableHead className="text-right">{f.agents.today}</TableHead>
                <TableHead className="w-[30%] min-w-[150px]">{f.agents.passRate}</TableHead>
                <TableHead className="text-right">{f.agents.last}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.agents.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <span className="block font-medium">{a.name}</span>
                    <span className="block text-caption text-ink-3">{a.district}</span>
                  </TableCell>
                  <TableCell className="text-right">{n(a.open)}</TableCell>
                  <TableCell className="text-right text-ink-2">{n(a.today)}</TableCell>
                  <TableCell>
                    {a.passRate === null ? (
                      <span className="text-ink-3">–</span>
                    ) : (
                      <div className="flex items-center gap-3">
                        <Meter value={a.passRate} className="min-w-0 flex-1" />
                        <span className="w-12 shrink-0 text-right text-ink-2">{formatShare(locale, a.passRate)}</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right text-ink-2">{a.last ? <TimeAgo value={a.last} /> : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ListOrTable>
        <Pager t={t} locale={locale} path="/field" params={flatParams(sp)} page={data.agentsPage} pageSize={agentsSize} total={data.agentsTotal} capped={data.agentsCapped} pageKey="agents" sizeKey="asize" />
      </Panel>

      <Panel tour="field-visits" className="mt-5">
        <PanelTitle title={f.visits.title} note={fill(t.common.latest, { shown: n(data.latest.length), total: countText(locale, data.latestTotal, data.latestCapped) })} />
        <VisitTable rows={data.latest} t={t} locale={locale} className="mt-3" />
        {data.latestTotal > data.latest.length ? <ViewAll href="/field/visits" label={fill(t.common.viewAll, { n: countText(locale, data.latestTotal, data.latestCapped) })} /> : null}
      </Panel>
    </Page>
  );
}
