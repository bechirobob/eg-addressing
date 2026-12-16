import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { RefLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { LinkTabs } from "@/components/registry/link-tabs";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { RowList } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, formatNumber } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { districtOptions } from "@/lib/data/registry";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
import { FIELD_STATES, listVisits, VISIT_VIEWS } from "@/lib/data/work";
import { sizeParam } from "@/lib/paging";
import { vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

/** Every field visit, paged: the latest changes, the review queue and past decisions. */
export default async function VisitsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const view = oneOf(sp.view, VISIT_VIEWS) ?? "latest";
  const size = sizeParam(sp.size);
  const filters = { view, state: oneOf(sp.state, FIELD_STATES), district: textParam(sp.district, 20) };
  const [{ rows, total, capped, page }, districts] = await Promise.all([listVisits(filters, pageParam(sp.page), size), districtOptions()]);
  const f = t.field;
  const metres = (v: number | null) => (v === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, v, { maximumFractionDigits: 1 }) }));

  return (
    <Page>
      <Link href="/field" className="-ml-1 inline-flex h-10 items-center gap-1 rounded-[var(--radius-sm)] px-1 text-body text-ink-2 hover:text-ink sm:h-8">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {f.title}
      </Link>
      <PageHeader title={f.visits.title} />
      <Panel className="mt-6">
        <LinkTabs
          label={f.visits.title}
          active={view}
          tabs={[
            { key: "latest", href: "/field/visits", label: f.visits.title },
            { key: "waiting", href: "/field/visits?view=waiting", label: t.review.queue.title },
            { key: "decided", href: "/field/visits?view=decided", label: t.review.decided.title },
          ]}
        />
        <div className="mt-4">
          <Filtered
            total={countText(locale, total, capped)}
            fields={[
              { key: "state", kind: "select", label: f.visits.state, options: vocabOptions(t, "field", FIELD_STATES) },
              { key: "district", kind: "select", label: t.requests.cols.district, options: districts },
            ]}
          >
            {rows.length === 0 ? (
              <Empty>{t.common.noResults}</Empty>
            ) : (
              <>
                <RowList
                  className="mt-4"
                  items={rows.map((v) => ({
                    key: v.no,
                    href: `/requests/${v.caseNo}`,
                    primary: <span className="font-mono text-[13px]">{v.no}</span>,
                    secondary: `${v.agent} · ${v.district}`,
                    tertiary: <TimeAgo value={v.updatedAt} />,
                    aside: <StateTag vocab="field" value={v.state} />,
                  }))}
                />
                <Table tall wrapperClassName="mt-4 hidden sm:block">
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
                    {rows.map((v) => (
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
                        <TableCell className="text-right text-ink-2">{metres(v.accuracy)}</TableCell>
                        <TableCell className="text-right text-ink-2">
                          <TimeAgo value={v.updatedAt} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
            <Pager t={t} locale={locale} path="/field/visits" params={flatParams(sp)} page={page} pageSize={size} total={total} capped={capped} />
          </Filtered>
        </div>
      </Panel>
    </Page>
  );
}
