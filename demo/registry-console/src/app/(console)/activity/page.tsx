import Link from "next/link";
import { NewSince } from "@/components/live/new-since";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { countText, Pager } from "@/components/registry/pager";
import { DateText } from "@/components/registry/time";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { ListOrTable, RowList, SWITCH } from "@/components/ui/row-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill } from "@/i18n/config";
import type { Dict } from "@/i18n/en";
import { getDict } from "@/i18n/server";
import { countRows, paged } from "@/lib/data/paging";
import { events } from "@/lib/data/live";
import { districtOptions, recordIdByCode, recordSubjects } from "@/lib/data/registry";
import { requestIdByNumber, requestSubjects } from "@/lib/data/work";
import { flatParams, oneOf, pageParam, textParam, Where } from "@/lib/data/sql";
import { sizeParam } from "@/lib/paging";
import { eventColour, eventTitle } from "@/lib/events";
import { vocab, vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

const SUBJECTS = ["intake_case", "field_assignment", "location_record", "public_code_alias", "correction_case", "dispute_case", "publication_release"] as const;
const ACTORS = ["staff", "resident", "system", "import"] as const;
const RECORD_CODE = /^(AN|BI|RM)-[A-Z]{4}-\d{4}$/;
const REQUEST_NUMBER = /^REQ-\d{4}-\d{6}$/;

/** A state value in plain words, read from whichever vocabulary its subject uses. */
function stateWords(t: Dict, kind: string, value: string | null): string {
  if (!value) return "–";
  const group = kind === "intake_case" ? "intake" : kind === "field_assignment" ? "field" : kind === "location_record" ? "record" : kind === "public_code_alias" ? "code" : kind === "publication_release" ? "release" : "case";
  return vocab(t, group, value);
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const page = pageParam(sp.page);
  const size = sizeParam(sp.size);
  const w = new Where();
  const subject = oneOf(sp.subject, SUBJECTS);
  const actor = oneOf(sp.actor, ACTORS);
  const district = textParam(sp.district, 20);
  if (subject) w.add((p) => `e.subject_kind = ${p}`, subject);
  if (actor) w.add((p) => `e.actor_kind = ${p}`, actor);
  if (district) w.add((p) => `e.district_code = ${p}`, district);
  // One record or one request, with everything that hangs off it: the target of "see all" links
  // from the detail pages. Values that are not a code or number match nothing rather than everything.
  const scopeKey = sp.record ? "record" : sp.request ? "request" : null;
  const scopeRef = textParam(scopeKey === "record" ? sp.record : sp.request, 24)?.toUpperCase() ?? null;
  const scope = scopeKey && scopeRef ? { key: scopeKey, ref: scopeRef } : null;
  if (scope) {
    const valid = scope.key === "record" ? RECORD_CODE.test(scope.ref) : REQUEST_NUMBER.test(scope.ref);
    const id = valid ? await (scope.key === "record" ? recordIdByCode(scope.ref) : requestIdByNumber(scope.ref)) : null;
    if (id === null) w.raw("false");
    else w.add((p) => (scope.key === "record" ? recordSubjects(p) : requestSubjects(p)), id);
  }
  const [{ rows, total, capped, page: current }, districts] = await Promise.all([
    paged({
      page,
      size,
      rows: (offset) => events(String(w), w.params, size, "desc", offset),
      count: () => countRows(`from audit_event e where ${w}`, w.params),
    }),
    districtOptions(),
  ]);
  const a = t.activity;
  const top = rows[0]?.id ?? 0;
  const unscoped = new URLSearchParams(Object.entries(flatParams(sp)).filter(([k, v]) => v && k !== "record" && k !== "request" && k !== "page") as [string, string][]).toString();

  return (
    <Page>
      <PageHeader title={a.title} lead={a.lead} aside={current === 1 && !subject && !actor && !district && !scope ? <NewSince after={top} /> : undefined} />
      <Panel className="mt-6">
        <Filtered
          tour="activity-filters"
          total={fill(a.total, { n: countText(locale, total, capped) })}
          fields={[
            { key: "subject", kind: "select", label: a.filters.subject, options: SUBJECTS.map((s) => ({ value: s, label: a.subjects[s] })) },
            { key: "actor", kind: "select", label: a.filters.actor, options: vocabOptions(t, "actor", ACTORS) },
            { key: "district", kind: "select", label: a.filters.district, options: districts },
          ]}
        >
          {scope ? (
            <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-body text-ink-2">
              <span>
                {t.common.scopedTo.split("{ref}")[0]}
                <span className="font-mono text-[13px] text-ink">{scope.ref}</span>
              </span>
              <Link href={unscoped ? `/activity?${unscoped}` : "/activity"} className="inline-flex h-10 items-center text-ink underline underline-offset-4 sm:h-auto">
                {t.common.seeAll}
              </Link>
            </p>
          ) : null}
          {rows.length === 0 ? (
            <Empty>{t.common.noResults}</Empty>
          ) : (
            <ListOrTable className="mt-4">
              <RowList
                tour="activity-table"
                items={rows.map((e) => ({
                  key: String(e.id),
                  href: e.href,
                  lead: <span aria-hidden="true" className="block size-2 rounded-full" style={{ background: eventColour(e) }} />,
                  primary: `${eventTitle(t, e)} · ${e.subjectRef}`,
                  secondary: `${e.fromState ? `${stateWords(t, e.subjectKind, e.fromState)} → ` : ""}${stateWords(t, e.subjectKind, e.toState)}`,
                  tertiary: (
                    <>
                      <DateText value={e.at} withTime /> · {e.actorName ?? vocab(t, "actor", e.actorKind)}
                      {e.district ? ` · ${e.district}` : ""}
                    </>
                  ),
                }))}
              />
              <Table tall wrapperClassName={SWITCH["3xl"].table} data-tour="activity-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead data-tour="activity-what">{a.cols.what}</TableHead>
                    <TableHead>{a.cols.change}</TableHead>
                    <TableHead>{a.cols.by}</TableHead>
                    <TableHead className="text-right">{a.cols.when}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: eventColour(e) }} />
                          {eventTitle(t, e)}
                        </span>
                        <span className="block pl-4">
                          {e.href ? (
                            <Link href={e.href} className="font-mono text-caption text-ink-3 underline-offset-4 hover:text-ink hover:underline">
                              {e.subjectRef}
                            </Link>
                          ) : (
                            <span className="font-mono text-caption text-ink-3">{e.subjectRef}</span>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-ink-2">
                        {e.fromState ? `${stateWords(t, e.subjectKind, e.fromState)} → ` : ""}
                        {stateWords(t, e.subjectKind, e.toState)}
                      </TableCell>
                      <TableCell className="text-ink-2">
                        {e.actorName ?? vocab(t, "actor", e.actorKind)}
                        <span className="block text-caption text-ink-3">{e.district ?? "–"}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-ink-2">
                        <DateText value={e.at} withTime />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ListOrTable>
          )}
          <Pager t={t} locale={locale} path="/activity" params={flatParams(sp)} page={current} pageSize={size} total={total} capped={capped} />
        </Filtered>
      </Panel>
    </Page>
  );
}
