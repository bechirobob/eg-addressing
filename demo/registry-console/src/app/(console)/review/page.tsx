import { RefLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo, Wait } from "@/components/registry/time";
import { KeyFigure, KeyFigures } from "@/components/ui/key-figures";
import { Page, PageHeader } from "@/components/ui/page";
import { countText } from "@/components/registry/pager";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { RowList } from "@/components/ui/row-list";
import { ViewAll } from "@/components/ui/view-all";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, formatNumber } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { reviewQueue } from "@/lib/data/work";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const [{ t, locale }, data] = await Promise.all([getDict(), reviewQueue()]);
  const r = t.review;
  const n = (v: number) => formatNumber(locale, v);
  const metres = (v: number | null) => (v === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, v, { maximumFractionDigits: 1 }) }));
  const hoursSince = (at: string | null) => (at ? (Date.now() - new Date(at).getTime()) / 3_600_000 : null);

  return (
    <Page>
      <PageHeader title={r.title} lead={r.lead} />
      <div className="mt-6">
        <KeyFigures tour="review-figures" className="xl:grid-cols-4">
          <KeyFigure label={r.figures.waiting} value={n(data.figures.waiting)} />
          <KeyFigure tour="review-oldest" label={r.figures.oldest} value={<Wait hours={data.figures.oldestHours} />} />
          <KeyFigure label={r.figures.passed} value={n(data.figures.passed)} tone="good" />
          <KeyFigure label={r.figures.recapture} value={n(data.figures.back)} tone={data.figures.back ? "alert" : undefined} />
        </KeyFigures>
      </div>

      <div className="mt-5 grid gap-5 2xl:grid-cols-2">
        <Panel tour="review-queue">
          <PanelTitle title={r.queue.title} note={r.queue.note} />
          {data.waiting.length === 0 ? (
            <Empty>{r.queue.empty}</Empty>
          ) : (
            <>
            <RowList
              className="mt-3"
              items={data.waiting.map((v) => ({
                key: v.no,
                href: `/requests/${v.caseNo}`,
                primary: <span className="font-mono text-[13px]">{v.no}</span>,
                secondary: `${v.agent} · ${v.district}`,
                tertiary: `${r.cols.evidence}: ${v.evidence} · ${metres(v.accuracy)}`,
                aside: <Wait hours={hoursSince(v.capturedAt)} />,
              }))}
            />
            <Table wrapperClassName="mt-3 hidden sm:block">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{r.cols.visit}</TableHead>
                  <TableHead>{r.cols.district}</TableHead>
                  <TableHead>{r.cols.agent}</TableHead>
                  <TableHead className="text-right">{r.cols.accuracy}</TableHead>
                  <TableHead className="text-right">{r.cols.evidence}</TableHead>
                  <TableHead className="text-right">{r.cols.waiting}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.waiting.map((v) => (
                  <TableRow key={v.no}>
                    <TableCell className="whitespace-nowrap">
                      <RefLink href={`/requests/${v.caseNo}`}>{v.no}</RefLink>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-ink-2">{v.district}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink-2">{v.agent}</TableCell>
                    <TableCell className="text-right text-ink-2">{metres(v.accuracy)}</TableCell>
                    <TableCell className="text-right text-ink-2">{v.evidence}</TableCell>
                    <TableCell className="text-right">
                      <Wait hours={hoursSince(v.capturedAt)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data.figures.waiting > data.waiting.length ? <ViewAll href="/field/visits?view=waiting" label={fill(t.common.viewAll, { n: n(data.figures.waiting) })} /> : null}
            </>
          )}
        </Panel>

        <Panel tour="review-decided">
          <PanelTitle title={r.decided.title} note={r.decided.note} />
          <RowList
            className="mt-3"
            items={data.decided.map((v) => ({
              key: v.no,
              href: `/requests/${v.caseNo}`,
              primary: <span className="font-mono text-[13px]">{v.no}</span>,
              secondary: v.reviewer ?? "–",
              tertiary: v.reviewedAt ? <TimeAgo value={v.reviewedAt} /> : "–",
              aside: v.quality ? <StateTag vocab="quality" value={v.quality} /> : undefined,
            }))}
          />
          <Table wrapperClassName="mt-3 hidden sm:block">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{r.cols.visit}</TableHead>
                <TableHead>{r.cols.reviewer}</TableHead>
                <TableHead>{r.cols.result}</TableHead>
                <TableHead>{t.field.visits.state}</TableHead>
                <TableHead className="text-right">{r.cols.decided}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.decided.map((v) => (
                <TableRow key={v.no}>
                  <TableCell className="whitespace-nowrap">
                    <RefLink href={`/requests/${v.caseNo}`}>{v.no}</RefLink>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-ink-2">{v.reviewer ?? "–"}</TableCell>
                  <TableCell>{v.quality ? <StateTag vocab="quality" value={v.quality} /> : "–"}</TableCell>
                  <TableCell>
                    <StateTag vocab="field" value={v.state} />
                  </TableCell>
                  <TableCell className="text-right text-ink-2">{v.reviewedAt ? <TimeAgo value={v.reviewedAt} /> : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.decidedTotal > data.decided.length ? <ViewAll href="/field/visits?view=decided" label={fill(t.common.viewAll, { n: countText(locale, data.decidedTotal, data.decidedCapped) })} /> : null}
        </Panel>
      </div>
    </Page>
  );
}
