// Field visits as a list on narrow space and a table on wide space, shared by the Field page and
// the full visit list. Five columns fit a laptop with the sidebar open: the visit with the request
// it serves, the agent with the district, the state with the attempt, the accuracy, the time.

import Link from "next/link";
import { StateTag } from "@/components/registry/state-tag";
import { TimeAgo } from "@/components/registry/time";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, formatNumber, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/en";

export interface VisitTableRow {
  no: string;
  caseNo: string;
  agent: string;
  district: string;
  state: string;
  attempt: number;
  accuracy: number | null;
  updatedAt: string;
}

export function VisitTable({ rows, t, locale, tall = false, className = "" }: { rows: VisitTableRow[]; t: Dict; locale: Locale; tall?: boolean; className?: string }) {
  const f = t.field.visits;
  const metres = (v: number | null) => (v === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, v, { maximumFractionDigits: 1 }) }));
  return (
    <ListOrTable className={className}>
      <RowList
        items={rows.map((v) => ({
          key: v.no,
          href: `/requests/${v.caseNo}`,
          primary: <span className="font-mono text-[13px]">{v.no}</span>,
          secondary: `${v.agent} · ${v.district}`,
          tertiary: <TimeAgo value={v.updatedAt} />,
          aside: <StateTag vocab="field" value={v.state} />,
        }))}
      />
      <Table tall={tall} wrapperClassName={SWITCH["3xl"].table}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{f.number}</TableHead>
            <TableHead>{f.agent}</TableHead>
            <TableHead>{f.state}</TableHead>
            <TableHead className="text-right">{f.accuracy}</TableHead>
            <TableHead className="text-right">{f.updated}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((v) => (
            <TableRow key={v.no}>
              <TableCell>
                <span className="block whitespace-nowrap font-mono text-[13px]">{v.no}</span>
                <Link href={`/requests/${v.caseNo}`} className="font-mono text-caption text-ink-3 underline-offset-4 hover:text-ink hover:underline">
                  {v.caseNo}
                </Link>
              </TableCell>
              <TableCell className="text-ink-2">
                {v.agent}
                <span className="block text-caption text-ink-3">{v.district}</span>
              </TableCell>
              <TableCell>
                <StateTag vocab="field" value={v.state} />
                <span className="block pl-5 text-caption text-ink-3">
                  {f.attempt} {formatNumber(locale, v.attempt)}
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap text-right text-ink-2">{metres(v.accuracy)}</TableCell>
              <TableCell className="whitespace-nowrap text-right text-ink-2">
                <TimeAgo value={v.updatedAt} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListOrTable>
  );
}
