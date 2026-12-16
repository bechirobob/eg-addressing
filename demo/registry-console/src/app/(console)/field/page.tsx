import { RefLink } from "@/components/registry/code";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { KeyFigure, KeyFigures } from "@/components/ui/key-figures";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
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

  return (
    <Page>
      <PageHeader title={f.title} lead={f.lead} />
      <div className="mt-6">
        <KeyFigures tour="field-figures" className="xl:grid-cols-4">
          <KeyFigure label={f.figures.assigned} value={n(data.figures.assigned)} />
          <KeyFigure label={f.figures.onSite} value={n(data.figures.onSite)} />
          <KeyFigure label={f.figures.captured} value={n(data.figures.captured)} tone="good" />
          <KeyFigure tour="field-recapture" label={f.figures.recapture} value={n(data.figures.recapture)} tone={data.figures.recapture ? "alert" : undefined} href="/review" />
        </KeyFigures>
      </div>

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
