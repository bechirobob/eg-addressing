import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordMap } from "@/components/map/record-map";
import { CodeLink, RefLink } from "@/components/registry/code";
import { EventList } from "@/components/registry/event-list";
import { Empty, Fact } from "@/components/registry/facts";
import { StateTag } from "@/components/registry/state-tag";
import { DateText } from "@/components/registry/time";
import { CopyButton } from "@/components/ui/copy-button";
import { ViewAll } from "@/components/ui/view-all";
import { Page } from "@/components/ui/page";
import { Panel, PanelTitle } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fill, formatNumber } from "@/i18n/config";
import type { Dict } from "@/i18n/en";
import { getDict } from "@/i18n/server";
import { recordByCode, recordParts } from "@/lib/data/registry";
import { decodeLocationCode, REGION_NAMES } from "@/lib/location-code";
import { vocab } from "@/lib/vocab";

export const dynamic = "force-dynamic";

const CODE = /^(AN|BI|RM)-[A-Z]{4}-\d{4}$/;

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: decodeURIComponent(code).toUpperCase() };
}

export default async function RecordPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).toUpperCase();
  const record = CODE.test(code) ? await recordByCode(code) : null;
  if (!record) notFound();
  const [{ t, locale }, parts] = await Promise.all([getDict(), recordParts(record.id)]);
  const r = t.record;
  const decoded = decodeLocationCode(record.code);
  const [region, area, spot] = record.code.split("-");

  return (
    <Page>
      <Link href="/addresses" className="-ml-1 inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] px-1 text-body text-ink-2 hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t.addresses.title}
      </Link>

      <header className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div data-tour="record-head" className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-[32px] font-semibold leading-[40px] tracking-[0.02em] text-ink sm:text-[40px] sm:leading-[48px]">{record.code}</h1>
            <CopyButton value={record.code} />
          </div>
          <p className="mt-1 max-w-[64ch] text-body-lg text-ink-2">{record.label}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <StateTag vocab="record" value={record.state} />
            <StateTag vocab="code" value={record.codeState} />
          </div>
        </div>
        {decoded ? (
          <dl data-tour="record-story" className="grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-md)] border border-line bg-line text-center lg:w-[420px]">
            <Story label={r.story.region} value={region} note={REGION_NAMES[decoded.region]} />
            <Story label={r.story.area} value={area} note={r.story.areaNote} />
            <Story label={r.story.square} value={spot} note={fill(r.story.squareNote, { row: decoded.row, column: decoded.column })} />
          </dl>
        ) : null}
      </header>

      {record.askedCode ? (
        <p role="status" className="mt-4 rounded-[var(--radius-sm)] border border-ink/30 bg-sheet px-3 py-2 text-body text-ink-2">
          {fill(r.replacedBy, { asked: record.askedCode, code: record.code })}
        </p>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <Panel tour="record-map" className="flex flex-col p-0 sm:p-0">
          <RecordMap
            code={record.code}
            lng={record.lng}
            lat={record.lat}
            footprint={record.footprint}
            entrance={record.entrance}
            neighbours={parts.neighbours}
            label={`${r.location} ${record.code}`}
            className="min-h-[360px] flex-1 rounded-t-[var(--radius-md)] sm:min-h-[440px]"
          />
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-5 py-3 text-caption text-ink-2">
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 border border-ink bg-signal" />
              {r.mapLegend.square}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-3.5 border border-ink bg-ink/10" />
              {r.mapLegend.building}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-slate" />
              {r.mapLegend.entrance}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-green" />
              {r.neighbours}
            </li>
          </ul>
        </Panel>

        <Panel tour="record-facts">
          <PanelTitle title={r.facts} />
          <dl className="mt-3 divide-y divide-line/70 text-body">
            <Fact label={r.type}>{vocab(t, "recordType", record.recordType)}</Fact>
            <Fact label={r.district}>{record.district}</Fact>
            <Fact label={r.province}>{record.province}</Fact>
            <Fact label={r.locality}>{record.locality ?? "–"}</Fact>
            <Fact label={r.street}>{record.street ?? "–"}</Fact>
            <Fact label={r.coordinates}>
              <span className="font-mono text-[13px]">
                {record.lat.toFixed(6)}, {record.lng.toFixed(6)}
              </span>
            </Fact>
            <Fact label={r.capture}>{vocab(t, "capture", record.captureMethod)}</Fact>
            <Fact label={r.accuracy}>{record.accuracy === null ? "–" : fill(t.common.metres, { n: formatNumber(locale, record.accuracy, { maximumFractionDigits: 1 }) })}</Fact>
            <Fact label={r.quality}>{vocab(t, "geometryQuality", record.quality)}</Fact>
            <Fact label={r.classification}>{vocab(t, "classification", record.classification)}</Fact>
            <Fact label={r.created}>
              <DateText value={record.createdAt} />
            </Fact>
            <Fact label={r.version}>{record.version}</Fact>
            {parts.origin ? (
              <Fact label={r.request}>
                <RefLink href={`/requests/${parts.origin}`}>{parts.origin}</RefLink>
              </Fact>
            ) : null}
          </dl>
        </Panel>
      </div>

      <Panel tour="record-tabs" className="mt-5">
        <Tabs defaultValue="history">
          <TabsList variant="line" className="w-full max-sm:grid max-sm:h-auto max-sm:grid-cols-3 max-sm:gap-x-3 max-sm:gap-y-0">
            <TabsTrigger value="history">
              {r.tabs.history} <Count n={parts.historyTotal} />
            </TabsTrigger>
            <TabsTrigger value="versions">
              {r.tabs.versions} <Count n={parts.versions.length} />
            </TabsTrigger>
            <TabsTrigger value="codes">
              {r.codes} <Count n={parts.codes.length} />
            </TabsTrigger>
            <TabsTrigger value="evidence">
              {r.tabs.evidence} <Count n={parts.evidence.length} />
            </TabsTrigger>
            <TabsTrigger value="releases">
              {r.tabs.publication} <Count n={parts.releases.length} />
            </TabsTrigger>
            <TabsTrigger value="cases">
              {r.tabs.cases} <Count n={parts.cases.length} />
            </TabsTrigger>
          </TabsList>

          <TabsContent value="history" className="pt-3">
            <EventList t={t} events={parts.history} />
            {parts.historyTotal > parts.history.length ? <ViewAll href={`/activity?record=${record.code}`} label={fill(t.common.viewAll, { n: formatNumber(locale, parts.historyTotal) })} /> : null}
          </TabsContent>

          <TabsContent value="versions">
            <ListOrTable>
              <RowList
                until="xl"
                items={parts.versions.map((v) => ({
                  key: String(v.version),
                  href: null,
                  primary: (
                    <>
                      {r.versionCols.version} {v.version}
                      {v.to === null ? <span className="ml-2 text-caption font-normal text-ink-2">{r.current}</span> : null}
                    </>
                  ),
                  secondary: v.label,
                  tertiary: v.reason ? vocab(t, "correction", v.reason) : r.firstVersion,
                  aside: <StateTag vocab="record" value={v.state} />,
                }))}
              />
              <Table wrapperClassName={SWITCH.xl.table}>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{r.versionCols.version}</TableHead>
                    <TableHead>{r.versionCols.label}</TableHead>
                    <TableHead>{r.versionCols.state}</TableHead>
                    <TableHead className="text-right">{r.versionCols.from}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parts.versions.map((v) => (
                    <TableRow key={v.version}>
                      <TableCell className="whitespace-nowrap">
                        {v.version}
                        {v.to === null ? <span className="block text-caption text-ink-3">{r.current}</span> : null}
                      </TableCell>
                      <TableCell className="text-ink-2">
                        {v.label}
                        <span className="block text-caption text-ink-3">{v.reason ? vocab(t, "correction", v.reason) : r.firstVersion}</span>
                      </TableCell>
                      <TableCell>
                        <StateTag vocab="record" value={v.state} />
                      </TableCell>
                      <TableCell className="text-right text-ink-2">
                        <DateText value={v.from} withTime />
                        {v.to ? (
                          <span className="block text-caption text-ink-3">
                            {r.versionCols.to} <DateText value={v.to} withTime />
                          </span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          </TabsContent>

          <TabsContent value="codes">
            <ListOrTable>
              <RowList
                until="xl"
                items={parts.codes.map((c) => ({
                  key: c.code,
                  href: c.code === record.code ? null : `/addresses/${c.code}`,
                  primary: <span className="font-mono text-[13px] tracking-[0.02em]">{c.code}</span>,
                  secondary: (
                    <>
                      {r.codeCols.issued} <DateText value={c.issuedAt} />
                    </>
                  ),
                  aside: <StateTag vocab="code" value={c.state} />,
                }))}
              />
              <Table wrapperClassName={SWITCH.xl.table}>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{r.codeCols.code}</TableHead>
                    <TableHead>{r.codeCols.state}</TableHead>
                    <TableHead className="text-right">{r.codeCols.issued}</TableHead>
                    <TableHead className="text-right">{r.codeCols.changed}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parts.codes.map((c) => (
                    <TableRow key={c.code}>
                      <TableCell>
                        <CodeLink code={c.code} />
                      </TableCell>
                      <TableCell>
                        <StateTag vocab="code" value={c.state} />
                      </TableCell>
                      <TableCell className="text-right text-ink-2">
                        <DateText value={c.issuedAt} withTime />
                      </TableCell>
                      <TableCell className="text-right text-ink-2">
                        <DateText value={c.changedAt} withTime />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          </TabsContent>

          <TabsContent value="evidence">
            {parts.evidence.length === 0 ? (
              <Empty>{r.noEvidence}</Empty>
            ) : (
              <>
                <p className="panel-note">{r.evidenceNote}</p>
                <ListOrTable className="mt-2">
                  <RowList
                    until="2xl"
                    items={parts.evidence.map((o) => ({
                      key: String(o.id),
                      href: null,
                      primary: vocab(t, "evidence", o.kind),
                      secondary: `${o.owner} · ${formatBytes(locale, o.size)} · ${vocab(t, "classification", o.classification)}`,
                      tertiary: (
                        <>
                          <DateText value={o.capturedAt} withTime />
                          <span className="font-mono"> · {o.sha256.slice(0, 12)}…</span>
                        </>
                      ),
                    }))}
                  />
                  <Table wrapperClassName={SWITCH["2xl"].table}>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{r.evidenceCols.kind}</TableHead>
                        <TableHead className="text-right">{r.evidenceCols.size}</TableHead>
                        <TableHead>{r.evidenceCols.classification}</TableHead>
                        <TableHead>{r.evidenceCols.hash}</TableHead>
                        <TableHead className="text-right">{r.evidenceCols.captured}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parts.evidence.map((o) => (
                        <TableRow key={o.id}>
                          <TableCell>
                            {vocab(t, "evidence", o.kind)}
                            <span className="block font-mono text-caption text-ink-3">{o.owner}</span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-ink-2">{formatBytes(locale, o.size)}</TableCell>
                          <TableCell className="text-ink-2">
                            {vocab(t, "classification", o.classification)}
                            <span className="block text-caption text-ink-3">{vocab(t, "retention", o.retention)}</span>
                          </TableCell>
                          <TableCell className="font-mono text-[12px] text-ink-3" title={o.sha256}>
                            {o.sha256.slice(0, 12)}…
                          </TableCell>
                          <TableCell className="text-right text-ink-2">
                            <DateText value={o.capturedAt} withTime />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ListOrTable>
              </>
            )}
          </TabsContent>

          <TabsContent value="releases">
            {parts.releases.length === 0 ? (
              <Empty>{r.noReleases}</Empty>
            ) : (
              <ListOrTable>
                <RowList
                  until="xl"
                  items={parts.releases.map((x) => ({
                    key: `${x.releaseNo}-${x.version}`,
                    href: `/releases/${x.releaseNo}`,
                    primary: <span className="font-mono text-[13px]">{x.releaseNo}</span>,
                    secondary: `${vocab(t, "projection", x.type)} · ${r.versionCols.version} ${x.version}`,
                    tertiary: <DateText value={x.publishedAt} withTime />,
                    aside: <StateTag vocab="release" value={x.state} />,
                  }))}
                />
                <Table wrapperClassName={SWITCH.xl.table}>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{r.releaseCols.release}</TableHead>
                      <TableHead>{r.releaseCols.state}</TableHead>
                      <TableHead>{r.versionCols.version}</TableHead>
                      <TableHead className="text-right">{r.releaseCols.when}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parts.releases.map((x) => (
                      <TableRow key={`${x.releaseNo}-${x.version}`}>
                        <TableCell>
                          <RefLink href={`/releases/${x.releaseNo}`}>{x.releaseNo}</RefLink>
                          <span className="block text-caption text-ink-3">{vocab(t, "projection", x.type)}</span>
                        </TableCell>
                        <TableCell>
                          <StateTag vocab="release" value={x.state} />
                        </TableCell>
                        <TableCell className="text-ink-2">
                          {x.version}
                          <span className="block text-caption text-ink-3">
                            {r.releaseCols.item}: {t.releases.detail.projection[x.projection as keyof Dict["releases"]["detail"]["projection"]] ?? x.projection}
                          </span>
                        </TableCell>
                        <TableCell className="text-right text-ink-2">
                          <DateText value={x.publishedAt} withTime />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ListOrTable>
            )}
          </TabsContent>

          <TabsContent value="cases">
            {parts.cases.length === 0 ? (
              <Empty>{r.noCases}</Empty>
            ) : (
              <ListOrTable>
                <RowList
                  until="xl"
                  items={parts.cases.map((c) => ({
                    key: c.caseNo,
                    href: null,
                    primary: <span className="font-mono text-[13px]">{c.caseNo}</span>,
                    secondary: `${c.kind === "correction" ? r.correction : r.dispute} · ${vocab(t, c.kind === "correction" ? "correction" : "dispute", c.type)}`,
                    tertiary: <DateText value={c.openedAt} withTime />,
                    aside: <StateTag vocab="case" value={c.state} />,
                  }))}
                />
                <Table wrapperClassName={SWITCH.xl.table}>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{r.caseCols.case}</TableHead>
                      <TableHead>{r.caseCols.type}</TableHead>
                      <TableHead>{r.caseCols.state}</TableHead>
                      <TableHead className="text-right">{r.caseCols.opened}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parts.cases.map((c) => (
                      <TableRow key={c.caseNo}>
                        <TableCell>
                          <span className="block font-mono text-[13px]">{c.caseNo}</span>
                          <span className="block text-caption text-ink-3">{c.kind === "correction" ? r.correction : r.dispute}</span>
                        </TableCell>
                        <TableCell className="text-ink-2">{vocab(t, c.kind === "correction" ? "correction" : "dispute", c.type)}</TableCell>
                        <TableCell>
                          <StateTag vocab="case" value={c.state} />
                        </TableCell>
                        <TableCell className="text-right text-ink-2">
                          <DateText value={c.openedAt} withTime />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ListOrTable>
            )}
          </TabsContent>
        </Tabs>
      </Panel>
    </Page>
  );
}

function Story({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-paper px-3 py-3">
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="mt-0.5 font-mono text-[20px] font-semibold leading-7 text-ink">{value}</dd>
      <dd className="text-caption text-ink-2">{note}</dd>
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="text-caption text-ink-3">{n}</span>;
}

function formatBytes(locale: "en" | "es", bytes: number): string {
  if (bytes >= 1_000_000) return `${formatNumber(locale, bytes / 1_000_000, { maximumFractionDigits: 1 })} MB`;
  return `${formatNumber(locale, Math.round(bytes / 1000))} kB`;
}
