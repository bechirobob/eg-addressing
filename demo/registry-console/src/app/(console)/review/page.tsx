import { RefLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo, Wait } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { countText } from "@/components/registry/pager";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { BarList, SplitBar } from "@/components/ui/progress";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { vocab } from "@/lib/vocab";
import { ViewAll } from "@/components/ui/view-all";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, formatNumber, formatShare } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { reviewQueue } from "@/lib/data/work";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const [{ t, locale }, data] = await Promise.all([getDict(), reviewQueue()]);
  const r = t.review;
  const n = (v: number) => formatNumber(locale, v);
  const decided = data.figures.passed + data.figures.warned + data.figures.back;
  const metres = (v: number | null) => (v === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, v, { maximumFractionDigits: 1 }) }));
  const hoursSince = (at: string | null) => (at ? (Date.now() - new Date(at).getTime()) / 3_600_000 : null);

  return (
    <Page>
      <PageHeader title={r.title} lead={r.lead} />
      <Panel tour="review-figures" flush className="mt-6">
        <div className="grid divide-y divide-line xl:grid-cols-2 xl:divide-x xl:divide-y-0">
          <section aria-labelledby="review-age" className="min-w-0 p-5 sm:p-6">
            <PanelTitle id="review-age" title={r.age.title} note={r.age.note} action={<p className="tnum text-[22px]/7 font-semibold text-ink">{n(data.figures.waiting)}</p>} />
            <div className="mt-4">
              <BarList
                fill="bg-magenta/15"
                format={n}
                rows={[
                  { key: "h6", label: r.age.h6, value: data.ages.h6 },
                  { key: "h12", label: r.age.h12, value: data.ages.h12 },
                  { key: "h24", label: r.age.h24, value: data.ages.h24 },
                  { key: "older", label: r.age.older, value: data.ages.older },
                ]}
              />
            </div>
            <p className="tnum mt-3 text-caption text-ink-2">
              {r.age.oldest}
              <Wait hours={data.figures.oldestHours} />
            </p>
          </section>
          <section aria-labelledby="review-decided" className="min-w-0 p-5 sm:p-6">
            <PanelTitle id="review-decided" title={r.decisions.title} note={r.decisions.note} />
            <p className="tnum mt-4 text-[30px]/9 font-semibold tracking-[-0.02em] text-ink">{decided ? fill(r.decisions.share, { share: formatShare(locale, (data.figures.passed + data.figures.warned) / decided) }) : "–"}</p>
            <div className="mt-4">
              <SplitBar
                format={n}
                parts={[
                  { label: r.decisions.passed, value: data.figures.passed, fill: "bg-green" },
                  { label: r.decisions.warned, value: data.figures.warned, fill: "bg-seq-3" },
                  { label: r.decisions.back, value: data.figures.back, fill: "bg-route" },
                ]}
              />
            </div>
          </section>
        </div>
      </Panel>

      <div className="mt-5 grid gap-5 2xl:grid-cols-2">
        <Panel tour="review-queue">
          <PanelTitle title={r.queue.title} note={r.queue.note} />
          {data.waiting.length === 0 ? (
            <Empty>{r.queue.empty}</Empty>
          ) : (
            <>
            <ListOrTable className="mt-3">
              <RowList
                until="xl"
                items={data.waiting.map((v) => ({
                  key: v.no,
                  href: `/requests/${v.caseNo}`,
                  primary: <span className="font-mono text-[13px]">{v.no}</span>,
                  secondary: `${v.agent} · ${v.district}`,
                  tertiary: `${r.cols.evidence}: ${v.evidence} · ${metres(v.accuracy)}`,
                  aside: <Wait hours={hoursSince(v.capturedAt)} />,
                }))}
              />
              <Table wrapperClassName={SWITCH.xl.table}>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{r.cols.visit}</TableHead>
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
                      <TableCell className="text-ink-2">
                        {v.agent}
                        <span className="block text-caption text-ink-3">{v.district}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-ink-2">{metres(v.accuracy)}</TableCell>
                      <TableCell className="text-right text-ink-2">{v.evidence}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <Wait hours={hoursSince(v.capturedAt)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
            {data.figures.waiting > data.waiting.length ? <ViewAll href="/field/visits?view=waiting" label={fill(t.common.viewAll, { n: n(data.figures.waiting) })} /> : null}
            </>
          )}
        </Panel>

        <Panel tour="review-decided">
          <PanelTitle title={r.decided.title} note={r.decided.note} />
          <ListOrTable className="mt-3">
            <RowList
              until="xl"
              items={data.decided.map((v) => ({
                key: v.no,
                href: `/requests/${v.caseNo}`,
                primary: <span className="font-mono text-[13px]">{v.no}</span>,
                secondary: v.reviewer ?? "–",
                tertiary: v.reviewedAt ? <TimeAgo value={v.reviewedAt} /> : "–",
                aside: v.quality ? <StateTag vocab="quality" value={v.quality} /> : undefined,
              }))}
            />
            <Table wrapperClassName={SWITCH.xl.table}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{r.cols.visit}</TableHead>
                  <TableHead>{r.cols.result}</TableHead>
                  <TableHead className="text-right">{r.cols.decided}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.decided.map((v) => (
                  <TableRow key={v.no}>
                    <TableCell>
                      <RefLink href={`/requests/${v.caseNo}`}>{v.no}</RefLink>
                      <span className="block text-caption text-ink-3">{v.reviewer ?? "–"}</span>
                    </TableCell>
                    <TableCell>
                      {v.quality ? <StateTag vocab="quality" value={v.quality} /> : "–"}
                      <span className="block pl-5 text-caption text-ink-3">{vocab(t, "field", v.state)}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-ink-2">{v.reviewedAt ? <TimeAgo value={v.reviewedAt} /> : "–"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ListOrTable>
          {data.decidedTotal > data.decided.length ? <ViewAll href="/field/visits?view=decided" label={fill(t.common.viewAll, { n: countText(locale, data.decidedTotal, data.decidedCapped) })} /> : null}
        </Panel>
      </div>
    </Page>
  );
}
