import { RefLink } from "@/components/registry/code";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { HourColumns, StageBars } from "@/components/ui/progress";
import { RowList } from "@/components/ui/row-list";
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
        <RowList
          className="mt-3"
          items={data.agents.map((a) => ({
            key: String(a.id),
            href: null,
            primary: a.name,
            secondary: a.district,
            tertiary: `${f.agents.open}: ${n(a.open)} · ${f.agents.today}: ${n(a.today)}${a.passRate === null ? "" : ` · ${formatShare(locale, a.passRate)}`}`,
          }))}
        />
        <Table wrapperClassName="mt-3 hidden sm:block">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{f.agents.name}</TableHead>
              <TableHead>{f.agents.district}</TableHead>
              <TableHead className="text-right">{f.agents.open}</TableHead>
              <TableHead className="text-right">{f.agents.today}</TableHead>
              <TableHead className="w-[28%] min-w-[160px]">{f.agents.passRate}</TableHead>
              <TableHead className="text-right">{f.agents.last}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.agents.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-nowrap font-medium">{a.name}</TableCell>
                <TableCell className="whitespace-nowrap text-ink-2">{a.district}</TableCell>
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
                <TableCell className="text-right text-ink-2">{a.last ? <TimeAgo value={a.last} /> : "–"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager t={t} locale={locale} path="/field" params={flatParams(sp)} page={data.agentsPage} pageSize={agentsSize} total={data.agentsTotal} capped={data.agentsCapped} pageKey="agents" sizeKey="asize" />
      </Panel>

      <Panel tour="field-visits" className="mt-5">
        <PanelTitle title={f.visits.title} note={fill(t.common.latest, { shown: n(data.latest.length), total: countText(locale, data.latestTotal, data.latestCapped) })} />
        <RowList
          className="mt-3"
          items={data.latest.map((v) => ({
            key: v.no,
            href: `/requests/${v.caseNo}`,
            primary: <span className="font-mono text-[13px]">{v.no}</span>,
            secondary: `${v.agent} · ${v.district}`,
            tertiary: <TimeAgo value={v.updatedAt} />,
            aside: <StateTag vocab="field" value={v.state} />,
          }))}
        />
        <Table wrapperClassName="mt-3 hidden sm:block">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{f.visits.number}</TableHead>
              <TableHead>{t.requests.cols.number}</TableHead>
              <TableHead>{f.visits.agent}</TableHead>
              <TableHead>{t.requests.cols.district}</TableHead>
              <TableHead>{f.visits.state}</TableHead>
              <TableHead className="text-right">{f.visits.attempt}</TableHead>
              <TableHead className="text-right">{f.visits.accuracy}</TableHead>
              <TableHead className="text-right">{f.visits.updated}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.latest.map((v) => (
              <TableRow key={v.no}>
                <TableCell className="whitespace-nowrap font-mono text-[13px]">{v.no}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <RefLink href={`/requests/${v.caseNo}`}>{v.caseNo}</RefLink>
                </TableCell>
                <TableCell className="whitespace-nowrap text-ink-2">{v.agent}</TableCell>
                <TableCell className="whitespace-nowrap text-ink-2">{v.district}</TableCell>
                <TableCell>
                  <StateTag vocab="field" value={v.state} />
                </TableCell>
                <TableCell className="text-right text-ink-2">{v.attempt}</TableCell>
                <TableCell className="text-right text-ink-2">{v.accuracy === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, v.accuracy, { maximumFractionDigits: 1 }) })}</TableCell>
                <TableCell className="text-right text-ink-2">
                  <TimeAgo value={v.updatedAt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data.latestTotal > data.latest.length ? <ViewAll href="/field/visits" label={fill(t.common.viewAll, { n: countText(locale, data.latestTotal, data.latestCapped) })} /> : null}
      </Panel>
    </Page>
  );
}
