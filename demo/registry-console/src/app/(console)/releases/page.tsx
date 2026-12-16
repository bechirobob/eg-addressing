import { Lock } from "lucide-react";
import { RefLink } from "@/components/registry/code";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { DateText } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { listReleases, RELEASE_STATES, RELEASE_TYPES } from "@/lib/data/publication";
import { flatParams, oneOf, pageParam } from "@/lib/data/sql";
import { sizeParam } from "@/lib/paging";
import { vocab, vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

export default async function ReleasesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const page = pageParam(sp.page);
  const size = sizeParam(sp.size);
  const { rows, total, capped, page: current } = await listReleases({ type: oneOf(sp.type, RELEASE_TYPES), state: oneOf(sp.state, RELEASE_STATES) }, page, size);
  const r = t.releases;

  return (
    <Page>
      <PageHeader title={r.title} lead={r.lead} />
      <p data-tour="releases-locked" className="mt-4 flex max-w-[64ch] items-start gap-2 text-body text-ink-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />
        {r.locked}
      </p>
      <Panel className="mt-5">
        <Filtered
          tour="releases-filters"
          fields={[
            { key: "type", kind: "select", label: r.cols.type, options: vocabOptions(t, "projection", RELEASE_TYPES) },
            { key: "state", kind: "select", label: r.cols.state, options: vocabOptions(t, "release", RELEASE_STATES) },
          ]}
        >
          {rows.length === 0 ? (
            <Empty>{t.common.noResults}</Empty>
          ) : (
            <ListOrTable className="mt-4">
              <RowList
                tour="releases-table"
                items={rows.map((row) => ({
                  key: row.no,
                  href: `/releases/${row.no}`,
                  primary: <span className="font-mono text-[13px] tracking-[0.01em]">{row.no}</span>,
                  secondary: `${vocab(t, "projection", row.type)} · ${formatNumber(locale, row.items)} ${r.cols.items.toLowerCase()}`,
                  tertiary: <DateText value={row.publishedAt ?? row.cutAt} withTime />,
                  aside: <StateTag vocab="release" value={row.state} />,
                }))}
              />
              <Table tall wrapperClassName={SWITCH["3xl"].table} data-tour="releases-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{r.cols.number}</TableHead>
                    <TableHead>{r.cols.state}</TableHead>
                    <TableHead className="text-right">{r.cols.items}</TableHead>
                    <TableHead>{r.cols.cut}</TableHead>
                    <TableHead>{r.cols.published}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.no}>
                      <TableCell>
                        <RefLink href={`/releases/${row.no}`}>{row.no}</RefLink>
                        <span className="block text-caption text-ink-3">{vocab(t, "projection", row.type)}</span>
                      </TableCell>
                      <TableCell>
                        <StateTag vocab="release" value={row.state} />
                        <span className="block pl-5 text-caption text-ink-3">
                          {r.cols.approved}: {row.approvedBy ?? "–"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">{formatNumber(locale, row.items)}</TableCell>
                      <TableCell className="whitespace-nowrap text-ink-2">
                        <DateText value={row.cutAt} withTime />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-ink-2">
                        <DateText value={row.publishedAt} withTime />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          )}
          <Pager t={t} locale={locale} path="/releases" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
        </Filtered>
      </Panel>
    </Page>
  );
}
