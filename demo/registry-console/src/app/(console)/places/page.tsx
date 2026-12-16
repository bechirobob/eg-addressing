import Link from "next/link";
import { Fragment } from "react";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Meter } from "@/components/ui/tone";
import { fill, formatNumber, formatShare, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { one } from "@/lib/db";
import { placeCoverage, type PlaceRow } from "@/lib/data/system";
import { textParam } from "@/lib/data/sql";

export const dynamic = "force-dynamic";

function Covered({ locale, addresses, buildings }: { locale: Locale; addresses: number; buildings: number }) {
  if (!buildings) return <span className="text-ink-3">–</span>;
  const share = Math.min(1, addresses / buildings);
  return (
    <div className="flex items-center gap-3">
      <Meter value={share} className="min-w-0 flex-1" />
      <span className="w-12 shrink-0 text-right text-ink-2">{formatShare(locale, share)}</span>
    </div>
  );
}

export default async function PlacesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const focus = textParam(sp.province, 4);
  const [{ t, locale }, rows, reference] = await Promise.all([
    getDict(),
    placeCoverage(),
    one<{ package_id: string; package_version: string }>(`select package_id, package_version from reference_package order by loaded_at desc limit 1`),
  ]);
  const p = t.places;
  const n = (v: number) => formatNumber(locale, v);
  const provinces = new Map<string, { name: string; rows: PlaceRow[] }>();
  for (const row of rows) {
    if (!provinces.has(row.province)) provinces.set(row.province, { name: row.provinceName, rows: [] });
    provinces.get(row.province)!.rows.push(row);
  }
  const sum = (list: PlaceRow[], key: "addresses" | "buildings" | "open" | "agents" | "last7") => list.reduce((s, r) => s + r[key], 0);

  return (
    <Page>
      <PageHeader title={p.title} lead={p.lead} />
      {reference ? <p className="mt-2 text-caption text-ink-3">{fill(p.reference, { id: reference.package_id, version: reference.package_version })}</p> : null}
      <Panel className="mt-6">
        <ListOrTable>
          {/* Narrow form: a heading per province, then its districts as tappable rows. */}
          <div className={`${SWITCH["2xl"].list} space-y-6`}>
            {[...provinces.entries()].map(([code, province]) => {
              const dim = focus && focus !== code;
              const addresses = sum(province.rows, "addresses");
              const buildings = sum(province.rows, "buildings");
              return (
                <section key={code} id={`list-${code}`} aria-labelledby={`list-${code}-name`} className={dim ? "opacity-50" : ""}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h2 id={`list-${code}-name`} className="text-body font-semibold text-ink">
                      <Link href={`/places?province=${code}#list-${code}`} scroll={false} className="underline-offset-2 hover:underline">
                        {province.name}
                      </Link>
                    </h2>
                    <span className="tnum shrink-0 text-caption text-ink-3">
                      {fill(p.summary, { addresses: n(addresses), share: buildings ? formatShare(locale, Math.min(1, addresses / buildings)) : "–" })}
                    </span>
                  </div>
                  <RowList
                    until="2xl"
                    items={province.rows.map((d) => ({
                      key: d.code,
                      href: `/addresses?district=${d.code}`,
                      primary: d.name,
                      secondary: fill(p.summary, { addresses: n(d.addresses), share: d.buildings ? formatShare(locale, Math.min(1, d.addresses / d.buildings)) : "–" }),
                      tertiary: fill(p.work, { open: n(d.open), agents: n(d.agents) }),
                      aside: d.buildings ? <Meter value={Math.min(1, d.addresses / d.buildings)} className="w-14" /> : null,
                    }))}
                  />
                </section>
              );
            })}
          </div>
          <div className={SWITCH["2xl"].table}>
            <Table data-tour="places-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{p.cols.place}</TableHead>
                  <TableHead className="text-right">{p.cols.addresses}</TableHead>
                  <TableHead data-tour="places-share" className="w-[30%] min-w-[150px]">{p.cols.share}</TableHead>
                  <TableHead className="text-right">{p.cols.open}</TableHead>
                  <TableHead className="text-right">{p.cols.agents}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...provinces.entries()].map(([code, province], index) => {
                  const dim = focus && focus !== code;
                  const buildings = sum(province.rows, "buildings");
                  return (
                    <Fragment key={code}>
                      <TableRow id={code} className={`bg-sheet/60 hover:bg-sheet ${dim ? "opacity-50" : ""}`}>
                        <TableCell className="font-semibold">
                          <Link data-tour={index === 0 ? "places-province" : undefined} href={`/places?province=${code}#${code}`} scroll={false} className="underline-offset-2 hover:underline">
                            {province.name}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="block font-semibold">{n(sum(province.rows, "addresses"))}</span>
                          <span className="block text-caption text-ink-3">{fill(p.added, { n: n(sum(province.rows, "last7")) })}</span>
                        </TableCell>
                        <TableCell>
                          <Covered locale={locale} addresses={sum(province.rows, "addresses")} buildings={buildings} />
                          <span className="block text-caption text-ink-3">{fill(p.ofBuildings, { n: n(buildings) })}</span>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{n(sum(province.rows, "open"))}</TableCell>
                        <TableCell className="text-right font-semibold">{n(sum(province.rows, "agents"))}</TableCell>
                      </TableRow>
                      {province.rows.map((d) => (
                        <TableRow key={d.code} className={dim ? "opacity-50" : ""}>
                          <TableCell className="pl-4">
                            <Link href={`/addresses?district=${d.code}`} className="text-ink-2 underline-offset-2 hover:text-ink hover:underline">
                              {d.name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right">
                            <span className="block">{n(d.addresses)}</span>
                            <span className="block text-caption text-ink-3">{fill(p.added, { n: n(d.last7) })}</span>
                          </TableCell>
                          <TableCell>
                            <Covered locale={locale} addresses={d.addresses} buildings={d.buildings} />
                            <span className="block text-caption text-ink-3">{fill(p.ofBuildings, { n: n(d.buildings) })}</span>
                          </TableCell>
                          <TableCell className="text-right text-ink-2">
                            {d.open ? (
                              <Link href={`/requests?district=${d.code}&open=1`} className="underline-offset-2 hover:underline">
                                {n(d.open)}
                              </Link>
                            ) : (
                              "0"
                            )}
                          </TableCell>
                          <TableCell className="text-right text-ink-2">{n(d.agents)}</TableCell>
                        </TableRow>
                      ))}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </ListOrTable>
      </Panel>
    </Page>
  );
}
