import { CodeLink } from "@/components/registry/code";
import { Filtered } from "@/components/registry/filters";
import { countText, Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { RowList } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { CODE_STATES, districtOptions, listAddresses, RECORD_STATES, RECORD_TYPES } from "@/lib/data/registry";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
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
            <>
            <RowList
              tour="addresses-table"
              className="mt-4"
              items={rows.map((r) => ({
                key: String(r.id),
                href: r.code ? `/addresses/${r.code}` : null,
                primary: <span className="font-mono text-[13px] tracking-[0.02em]">{r.code ?? "–"}</span>,
                secondary: r.label,
                tertiary: `${r.district} · ${vocab(t, "recordType", r.recordType)}`,
                aside: <StateTag vocab="record" value={r.state} />,
              }))}
            />
            <Table tall wrapperClassName="mt-4 hidden sm:block" data-tour="addresses-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{a.cols.code}</TableHead>
                  <TableHead>{a.cols.place}</TableHead>
                  <TableHead>{a.cols.district}</TableHead>
                  <TableHead>{a.cols.type}</TableHead>
                  <TableHead>{a.cols.state}</TableHead>
                  <TableHead>{a.cols.codeState}</TableHead>
                  <TableHead className="text-right">{a.cols.version}</TableHead>
                  <TableHead className="text-right">{a.cols.updated}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{r.code ? <CodeLink code={r.code} /> : "–"}</TableCell>
                    <TableCell className="max-w-[320px] truncate text-ink-2">{r.label}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink-2">{r.district}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink-2">{vocab(t, "recordType", r.recordType)}</TableCell>
                    <TableCell>
                      <StateTag vocab="record" value={r.state} />
                    </TableCell>
                    <TableCell>{r.codeState ? <StateTag vocab="code" value={r.codeState} /> : "–"}</TableCell>
                    <TableCell className="text-right text-ink-2">{r.version}</TableCell>
                    <TableCell className="text-right text-ink-2">
                      <TimeAgo value={r.updatedAt} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </>
          )}
          <Pager t={t} locale={locale} path="/addresses" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
        </Filtered>
      </Panel>
    </Page>
  );
}
