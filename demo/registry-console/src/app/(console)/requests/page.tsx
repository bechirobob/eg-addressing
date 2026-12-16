import { RefLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { countText, Pager } from "@/components/registry/pager";
import { SourceKey, SourceMark } from "@/components/registry/source";
import { StateTag } from "@/components/registry/state-tag";
import { DateText, TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { districtOptions } from "@/lib/data/registry";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
import { sizeParam } from "@/lib/paging";
import { INTAKE_STATES, listRequests, requestSourceCounts, SOURCES } from "@/lib/data/work";
import { vocab, vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const page = pageParam(sp.page);
  const filters = {
    q: textParam(sp.q, 20),
    state: oneOf(sp.state, INTAKE_STATES),
    source: oneOf(sp.source, SOURCES),
    district: textParam(sp.district, 20),
    open: sp.open === "1",
  };
  const size = sizeParam(sp.size);
  const [{ rows, total, capped, page: current }, districts, bySource] = await Promise.all([listRequests(filters, page, size), districtOptions(), requestSourceCounts(filters)]);
  const r = t.requests;
  const counted = new Map(bySource.map((s) => [s.source, s.n]));

  return (
    <Page>
      <PageHeader title={r.title} lead={r.lead} />
      <Panel className="mt-6">
        <Filtered
          tour="requests-filters"
          also={["source"]}
          total={fill(r.total, { n: countText(locale, total, capped) })}
          fields={[
            { key: "q", kind: "search", label: r.filters.search, width: "w-full sm:w-56" },
            { key: "state", kind: "select", label: r.filters.state, options: vocabOptions(t, "intake", INTAKE_STATES) },
            { key: "district", kind: "select", label: r.filters.district, options: districts },
          ]}
        >
          <SourceKey
            tour="requests-sources"
            label={r.cols.from}
            clearLabel={t.common.allSources}
            path="/requests"
            params={flatParams(sp)}
            active={filters.source}
            items={SOURCES.map((source) => ({ source, label: vocab(t, "source", source), count: (counted.get(source) ?? 0).toLocaleString(locale) }))}
          />
          {rows.length === 0 ? (
            <Empty>{t.common.noResults}</Empty>
          ) : (
            <ListOrTable className="mt-4">
              <RowList
                tour="requests-table"
                items={rows.map((row) => ({
                  key: row.caseNo,
                  href: `/requests/${row.caseNo}`,
                  primary: <span className="font-mono text-[13px] tracking-[0.01em]">{row.caseNo}</span>,
                  secondary: (
                    <>
                      <SourceMark source={row.source} label={vocab(t, "source", row.source)} className="align-bottom" /> · {row.district}
                    </>
                  ),
                  tertiary: <DateText value={row.submittedAt} withTime />,
                  aside: <StateTag vocab="intake" value={row.state} />,
                }))}
              />
              <Table tall wrapperClassName={SWITCH["3xl"].table} data-tour="requests-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{r.cols.number}</TableHead>
                    <TableHead>{r.cols.from}</TableHead>
                    <TableHead>{r.cols.district}</TableHead>
                    <TableHead data-tour="requests-state">{r.cols.state}</TableHead>
                    <TableHead className="text-right">{r.cols.received}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.caseNo}>
                      <TableCell className="whitespace-nowrap">
                        <RefLink href={`/requests/${row.caseNo}`}>{row.caseNo}</RefLink>
                      </TableCell>
                      <TableCell className="text-ink-2">
                        <SourceMark source={row.source} label={vocab(t, "source", row.source)} />
                      </TableCell>
                      <TableCell className="text-ink-2">{row.district}</TableCell>
                      <TableCell>
                        <StateTag vocab="intake" value={row.state} />
                        {row.handler ? <span className="block pl-5 text-caption text-ink-3">{row.handler}</span> : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-ink-2">
                        <DateText value={row.submittedAt} withTime />
                        <span className="block text-caption text-ink-3">{row.closedAt ? "–" : <TimeAgo value={row.submittedAt} />}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          )}
          <Pager t={t} locale={locale} path="/requests" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
        </Filtered>
      </Panel>
    </Page>
  );
}
