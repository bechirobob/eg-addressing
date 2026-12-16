import { CodeWithPlace } from "@/components/registry/code";
import { Filtered } from "@/components/registry/filters";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { CODE_STATES, districtOptions, listAddresses, RECORD_STATES, RECORD_TYPES } from "@/lib/data/registry";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
import { regionOf } from "@/lib/region";
import { sizeParam } from "@/lib/paging";
import { vocab, vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;

export default async function AddressesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const page = pageParam(sp.page);
  const filters = {
    q: textParam(sp.q),
    state: oneOf(sp.state, RECORD_STATES),
    codeState: oneOf(sp.codeState, CODE_STATES),
    type: oneOf(sp.type, RECORD_TYPES),
    district: textParam(sp.district, 20),
  };
  const size = sizeParam(sp.size);
  const [{ rows, total, capped, page: current }, districts] = await Promise.all([listAddresses(filters, page, size), districtOptions()]);
  const a = t.addresses;

  return (
    <Page>
      <PageHeader title={a.title} lead={a.lead} />
      <Panel className="mt-6">
        <Filtered
          tour="addresses-filters"
          total={fill(a.total, { n: countText(locale, total, capped) })}
          fields={[
            { key: "q", kind: "search", label: a.filters.search, width: "w-full sm:w-64" },
            { key: "state", kind: "select", label: a.filters.state, options: vocabOptions(t, "record", RECORD_STATES) },
            { key: "codeState", kind: "select", label: a.filters.codeState, options: vocabOptions(t, "code", CODE_STATES) },
            { key: "type", kind: "select", label: a.filters.type, options: vocabOptions(t, "recordType", RECORD_TYPES) },
            { key: "district", kind: "select", label: a.filters.district, options: districts },
          ]}
        >
          {rows.length === 0 ? (
            <p className="py-10 text-center text-body text-ink-3">{t.common.noResults}</p>
          ) : (
            <ListOrTable className="mt-4">
              <RowList
                tour="addresses-table"
                items={rows.map((r) => ({
                  key: String(r.id),
                  href: r.code ? `/addresses/${r.code}` : null,
                  primary: <span className="font-mono text-[13px] tracking-[0.02em]">{r.code ?? "–"}</span>,
                  secondary: r.label,
                  tertiary: [regionOf(r.code), r.district, vocab(t, "recordType", r.recordType)].filter(Boolean).join(" · "),
                  aside: <StateTag vocab="record" value={r.state} />,
                }))}
              />
              <Table tall wrapperClassName={SWITCH["3xl"].table} data-tour="addresses-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{a.cols.code}</TableHead>
                    <TableHead>{a.cols.place}</TableHead>
                    <TableHead>{a.cols.state}</TableHead>
                    <TableHead className="text-right">{a.cols.version}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.code ? <CodeWithPlace code={r.code} district={r.district} /> : "–"}</TableCell>
                      <TableCell className="text-ink-2">
                        <span className="line-clamp-2 max-w-[38ch]">{r.label}</span>
                        <span className="block text-caption text-ink-3">{vocab(t, "recordType", r.recordType)}</span>
                      </TableCell>
                      <TableCell>
                        <StateTag vocab="record" value={r.state} />
                        <span className="block pl-5 text-caption text-ink-3">
                          {a.cols.codeState}: {r.codeState ? vocab(t, "code", r.codeState) : "–"}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-ink-2">
                        {r.version}
                        <span className="block text-caption text-ink-3">
                          <TimeAgo value={r.updatedAt} />
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          )}
          <Pager t={t} locale={locale} path="/addresses" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
        </Filtered>
      </Panel>
    </Page>
  );
}
