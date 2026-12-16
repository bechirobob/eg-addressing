import { ChevronLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeWithPlace } from "@/components/registry/code";
import { Empty, Fact, Facts } from "@/components/registry/facts";
import { Pager } from "@/components/registry/pager";
import { StateTag } from "@/components/registry/state-tag";
import { DateText } from "@/components/registry/time";
import { Page } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/i18n/config";
import type { Dict } from "@/i18n/en";
import { getDict } from "@/i18n/server";
import { regionOf } from "@/lib/region";
import { releaseByNumber } from "@/lib/data/publication";
import { flatParams, pageParam } from "@/lib/data/sql";
import { sizeParam } from "@/lib/paging";
import { vocab } from "@/lib/vocab";

export const dynamic = "force-dynamic";

const NUMBER = /^(PL|ST|SG)-[0-9W-]{4,12}$/;

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }) {
  return { title: decodeURIComponent((await params).no).toUpperCase() };
}

export default async function ReleasePage({ params, searchParams }: { params: Promise<{ no: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const no = decodeURIComponent((await params).no).toUpperCase();
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const size = sizeParam(sp.size);
  const found = NUMBER.test(no) ? await releaseByNumber(no, page, size) : null;
  if (!found) notFound();
  const { t, locale } = await getDict();
  const { release: r, items, total, capped, page: current } = found;
  const d = t.releases.detail;
  const projection = (value: string) => d.projection[value as keyof Dict["releases"]["detail"]["projection"]] ?? value;

  return (
    <Page>
      <Link href="/releases" className="-ml-1 inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] px-1 text-body text-ink-2 hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t.releases.title}
      </Link>
      <header className="mt-2">
        <h1 className="font-mono text-[28px] font-semibold leading-9 text-ink sm:text-[32px] sm:leading-10">{r.no}</h1>
        <p className="mt-1 text-body-lg text-ink-2">{vocab(t, "projection", r.type)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StateTag vocab="release" value={r.state} />
        </div>
      </header>
      {r.type === "signage-export" && r.state !== "published" ? (
        <p className="mt-4 flex max-w-[64ch] items-start gap-2 text-body text-ink-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />
          {t.releases.locked}
        </p>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <Panel className="self-start">
          <Facts>
            <Fact label={d.prepared}>
              <DateText value={r.cutAt} withTime />
            </Fact>
            <Fact label={d.requested}>
              <DateText value={r.requestedAt} withTime />
            </Fact>
            <Fact label={d.approvedAt}>
              <DateText value={r.approvedAt} withTime />
            </Fact>
            <Fact label={d.approvedBy}>{r.approvedBy ?? "–"}</Fact>
            <Fact label={d.publishedAt}>
              <DateText value={r.publishedAt} withTime />
            </Fact>
            <Fact label={t.releases.cols.items}>{formatNumber(locale, r.items)}</Fact>
            <Fact label={d.manifest}>
              {r.manifest ? (
                <span className="break-all font-mono text-[12px] text-ink-2" title={r.manifest}>
                  {r.manifest}
                </span>
              ) : (
                "–"
              )}
            </Fact>
          </Facts>
        </Panel>

        <Panel>
          <PanelTitle title={d.items} note={total ? `${formatNumber(locale, total)}` : undefined} />
          {r.type === "statistics" ? (
            <Empty>{d.aggregate}</Empty>
          ) : r.type === "signage-export" && items.length === 0 ? (
            <Empty>{t.releases.locked}</Empty>
          ) : items.length === 0 ? (
            <Empty>{t.common.noResults}</Empty>
          ) : (
            <>
              <ListOrTable className="mt-3">
                <RowList
                  items={items.map((i, n) => ({
                    key: `${i.code}-${n}`,
                    href: i.code ? `/addresses/${i.code}` : null,
                    primary: <span className="font-mono text-[13px] tracking-[0.02em]">{i.code ?? "–"}</span>,
                    secondary: i.label,
                    tertiary: [regionOf(i.code), i.district, projection(i.projection)].filter(Boolean).join(" · "),
                  }))}
                />
                <Table tall wrapperClassName={SWITCH["2xl"].table}>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{d.cols.code}</TableHead>
                      <TableHead>{d.cols.place}</TableHead>
                      <TableHead className="text-right">{d.cols.version}</TableHead>
                      <TableHead>{d.cols.state}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((i, n) => (
                      <TableRow key={`${i.code}-${n}`}>
                        <TableCell>{i.code ? <CodeWithPlace code={i.code} district={i.district} /> : "–"}</TableCell>
                        <TableCell className="text-ink-2">
                          <span className="line-clamp-2 max-w-[38ch]">{i.label}</span>
                        </TableCell>
                        <TableCell className="text-right text-ink-2">{i.version}</TableCell>
                        <TableCell className="text-ink-2">{projection(i.projection)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ListOrTable>
              <Pager t={t} locale={locale} path={`/releases/${r.no}`} params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
            </>
          )}
        </Panel>
      </div>
    </Page>
  );
}
