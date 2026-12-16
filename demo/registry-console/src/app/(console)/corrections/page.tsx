import { CodeLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { LinkTabs } from "@/components/registry/link-tabs";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { DateText } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { RowList } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
import { sizeParam } from "@/lib/paging";
import { CASE_STATES, listCases, openCaseCount } from "@/lib/data/work";
import { vocab, vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

export default async function CorrectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const kind = sp.tab === "disputes" ? "dispute" : "correction";
  const page = pageParam(sp.page);
  const openParam = oneOf(sp.status, ["open", "closed"] as const);
  const filters = { state: oneOf(sp.state, CASE_STATES), open: openParam === "open" ? true : openParam === "closed" ? false : null, q: textParam(sp.q, 20) };
  const size = sizeParam(sp.size);
  const [{ rows, total, capped, page: current }, corrections, disputes] = await Promise.all([listCases(kind, filters, page, size), openCaseCount("correction"), openCaseCount("dispute")]);
  const c = t.corrections;

  return (
    <Page>
      <PageHeader title={c.title} lead={c.lead} />
      <Panel className="mt-6">
        <LinkTabs
          tour="corrections-tabs"
          label={c.title}
          active={kind === "correction" ? "corrections" : "disputes"}
          tabs={[
            { key: "corrections", href: "/corrections", label: c.tabs.corrections, count: `${countText(locale, corrections.n, corrections.capped)} ${c.open.toLowerCase()}` },
            { key: "disputes", href: "/corrections?tab=disputes", label: c.tabs.disputes, count: `${countText(locale, disputes.n, disputes.capped)} ${c.open.toLowerCase()}` },
          ]}
        />
        <div className="mt-4">
          <Filtered
            tour="corrections-filters"
            total={fill(c.total, { n: countText(locale, total, capped) })}
            fields={[
              { key: "q", kind: "search", label: `${c.cols.case} / ${c.cols.code}`, width: "w-full sm:w-56" },
              {
                key: "status",
                kind: "select",
                label: c.cols.state,
                options: [
                  { value: "open", label: c.open },
                  { value: "closed", label: c.closed },
                ],
              },
              { key: "state", kind: "select", label: t.requests.filters.state, options: vocabOptions(t, "case", CASE_STATES) },
            ]}
          >
            {rows.length === 0 ? (
              <Empty>{t.common.noResults}</Empty>
            ) : (
              <>
              <RowList
                tour="corrections-table"
                className="mt-4"
                items={rows.map((row) => ({
                  key: row.caseNo,
                  href: row.code ? `/addresses/${row.code}` : null,
                  primary: <span className="font-mono text-[13px]">{row.caseNo}</span>,
                  secondary: `${vocab(t, kind === "correction" ? "correction" : "dispute", row.type)}${row.code ? ` · ${row.code}` : ""}`,
                  tertiary: (
                    <>
                      {row.handler ? `${row.handler} · ` : ""}
                      <DateText value={row.openedAt} withTime />
                    </>
                  ),
                  aside: <StateTag vocab="case" value={row.state} />,
                }))}
              />
              <Table tall wrapperClassName="mt-4 hidden sm:block" data-tour="corrections-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{c.cols.case}</TableHead>
                    <TableHead>{c.cols.code}</TableHead>
                    <TableHead>{c.cols.type}</TableHead>
                    {kind === "correction" ? <TableHead>{c.cols.from}</TableHead> : null}
                    <TableHead>{c.cols.state}</TableHead>
                    <TableHead>{c.cols.handler}</TableHead>
                    <TableHead className="text-right">{c.cols.opened}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.caseNo}>
                      <TableCell className="whitespace-nowrap font-mono text-[13px]">{row.caseNo}</TableCell>
                      <TableCell className="whitespace-nowrap">{row.code ? <CodeLink code={row.code} /> : "–"}</TableCell>
                      <TableCell className="whitespace-nowrap text-ink-2">{vocab(t, kind === "correction" ? "correction" : "dispute", row.type)}</TableCell>
                      {kind === "correction" ? <TableCell className="whitespace-nowrap text-ink-2">{vocab(t, "source", row.source)}</TableCell> : null}
                      <TableCell>
                        <StateTag vocab="case" value={row.state} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-ink-2">{row.handler ?? "–"}</TableCell>
                      <TableCell className="text-right text-ink-2">
                        <DateText value={row.openedAt} withTime />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </>
            )}
            <Pager t={t} locale={locale} path="/corrections" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
          </Filtered>
        </div>
      </Panel>
    </Page>
  );
}
