import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordMap } from "@/components/map/record-map";
import { CodeLink } from "@/components/registry/code";
import { EventList } from "@/components/registry/event-list";
import { Empty, Fact, Facts } from "@/components/registry/facts";
import { SourceMark } from "@/components/registry/source";
import { StateTag } from "@/components/registry/state-tag";
import { DateText } from "@/components/registry/time";
import { Page } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { Sep } from "@/components/ui/sep";
import { ViewAll } from "@/components/ui/view-all";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, formatNumber } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { requestByNumber } from "@/lib/data/work";
import { vocab } from "@/lib/vocab";

export const dynamic = "force-dynamic";

const NUMBER = /^REQ-\d{4}-\d{6}$/;

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }) {
  return { title: decodeURIComponent((await params).no).toUpperCase() };
}

export default async function RequestPage({ params }: { params: Promise<{ no: string }> }) {
  const no = decodeURIComponent((await params).no).toUpperCase();
  const found = NUMBER.test(no) ? await requestByNumber(no) : null;
  if (!found) notFound();
  const { t, locale } = await getDict();
  const { detail: d, visits, history, historyTotal, captured } = found;
  const r = t.requests;
  const metres = (n: number | null) => (n === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, n, { maximumFractionDigits: 1 }) }));

  return (
    <Page>
      <Link href="/requests" className="-ml-1 inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] px-1 text-body text-ink-2 hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {r.title}
      </Link>
      <header className="mt-2">
        <h1 className="font-mono text-[28px] font-semibold leading-9 tracking-[0.01em] text-ink sm:text-[32px] sm:leading-10">{d.caseNo}</h1>
        <p className="mt-1 flex flex-wrap items-center text-body-lg text-ink-2">
          <SourceMark source={d.source} label={vocab(t, "source", d.source)} />
          <Sep />
          {d.district}, {d.province}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StateTag vocab="intake" value={d.state} />
        </div>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <Panel className="flex flex-col p-0 sm:p-0">
          <RecordMap
            code={d.recordCode}
            lng={d.lng}
            lat={d.lat}
            footprint={d.footprint}
            entrance={null}
            marks={captured.map((c) => ({ lng: c.lng, lat: c.lat, label: c.no }))}
            label={`${r.detail.location} ${d.caseNo}`}
            className="min-h-[320px] flex-1 rounded-[var(--radius-md)] sm:min-h-[400px]"
          />
        </Panel>
        <Panel>
          <PanelTitle title={r.detail.location} />
          <Facts className="mt-3">
            <Fact label={r.cols.received}>
              <DateText value={d.submittedAt} withTime />
            </Fact>
            <Fact label={r.cols.from}>
              <SourceMark source={d.source} label={vocab(t, "source", d.source)} />
            </Fact>
            <Fact label={t.record.capture}>{vocab(t, "capture", d.captureMethod)}</Fact>
            <Fact label={t.record.accuracy}>{metres(d.accuracy)}</Fact>
            <Fact label={t.record.coordinates}>
              <span className="font-mono text-[13px]">
                {d.lat.toFixed(6)}, {d.lng.toFixed(6)}
              </span>
            </Fact>
            <Fact label={r.detail.handler}>{d.handler ?? "–"}</Fact>
            <Fact label={r.detail.contact}>
              <span className="text-ink-3">{r.detail.contactHidden}</span>
            </Fact>
            <Fact label={r.detail.record}>{d.recordCode ? <CodeLink code={d.recordCode} /> : "–"}</Fact>
          </Facts>
        </Panel>
      </div>

      <Panel className="mt-5">
        <PanelTitle title={r.detail.visits} />
        {visits.length === 0 ? (
          <Empty>{r.detail.noVisits}</Empty>
        ) : (
          <ListOrTable className="mt-3">
            <RowList
              until="2xl"
              items={visits.map((v) => ({
                key: v.no,
                href: null,
                primary: <span className="font-mono text-[13px]">{v.no}</span>,
                secondary: `${v.agent} · ${t.field.visits.attempt} ${formatNumber(locale, v.attempt)} · ${metres(v.accuracy)}`,
                tertiary: <DateText value={v.updatedAt} withTime />,
                aside: (
                  <span className="flex flex-col items-end gap-1">
                    <StateTag vocab="field" value={v.state} />
                    {v.quality ? <StateTag vocab="quality" value={v.quality} /> : null}
                  </span>
                ),
              }))}
            />
            <Table wrapperClassName={SWITCH["2xl"].table}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t.field.visits.number}</TableHead>
                  <TableHead>{t.field.visits.agent}</TableHead>
                  <TableHead>{t.field.visits.state}</TableHead>
                  <TableHead className="text-right">{t.field.visits.accuracy}</TableHead>
                  <TableHead>{t.review.cols.result}</TableHead>
                  <TableHead className="text-right">{t.field.visits.updated}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visits.map((v) => (
                  <TableRow key={v.no}>
                    <TableCell>
                      <span className="block whitespace-nowrap font-mono text-[13px]">{v.no}</span>
                      <span className="block text-caption text-ink-3">
                        {t.field.visits.attempt} {formatNumber(locale, v.attempt)}
                      </span>
                    </TableCell>
                    <TableCell className="text-ink-2">{v.agent}</TableCell>
                    <TableCell>
                      <StateTag vocab="field" value={v.state} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-ink-2">{metres(v.accuracy)}</TableCell>
                    <TableCell>
                      {v.quality ? <StateTag vocab="quality" value={v.quality} /> : <span className="text-ink-3">–</span>}
                      {v.reviewer ? <span className="block pl-5 text-caption text-ink-3">{v.reviewer}</span> : null}
                    </TableCell>
                    <TableCell className="text-right text-ink-2">
                      <DateText value={v.updatedAt} withTime />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ListOrTable>
        )}
      </Panel>

      <Panel className="mt-5">
        <PanelTitle title={r.detail.timeline} />
        <div className="mt-4">
          <EventList t={t} events={history} />
          {historyTotal > history.length ? <ViewAll href={`/activity?request=${d.caseNo}`} label={fill(t.common.viewAll, { n: formatNumber(locale, historyTotal) })} /> : null}
        </div>
      </Panel>
    </Page>
  );
}
