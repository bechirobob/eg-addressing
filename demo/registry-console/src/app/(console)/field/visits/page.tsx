import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Empty } from "@/components/registry/facts";
import { Filtered } from "@/components/registry/filters";
import { LinkTabs } from "@/components/registry/link-tabs";
import { countText, Pager } from "@/components/registry/pager";
import { VisitTable } from "@/components/registry/visit-table";
import { Page, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { getDict } from "@/i18n/server";
import { districtOptions } from "@/lib/data/registry";
import { flatParams, oneOf, pageParam, textParam } from "@/lib/data/sql";
import { FIELD_STATES, listVisits, VISIT_VIEWS } from "@/lib/data/work";
import { sizeParam } from "@/lib/paging";
import { vocabOptions } from "@/lib/vocab";

export const dynamic = "force-dynamic";

/** Every field visit, paged: the latest changes, the review queue and past decisions. */
export default async function VisitsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const view = oneOf(sp.view, VISIT_VIEWS) ?? "latest";
  const size = sizeParam(sp.size);
  const filters = { view, state: oneOf(sp.state, FIELD_STATES), district: textParam(sp.district, 20) };
  const [{ rows, total, capped, page }, districts] = await Promise.all([listVisits(filters, pageParam(sp.page), size), districtOptions()]);
  const f = t.field;

  return (
    <Page>
      <Link href="/field" className="-ml-1 inline-flex h-10 items-center gap-1 rounded-[var(--radius-sm)] px-1 text-body text-ink-2 hover:text-ink sm:h-8">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {f.title}
      </Link>
      <PageHeader title={f.visits.title} />
      <Panel className="mt-6">
        <LinkTabs
          label={f.visits.title}
          active={view}
          tabs={[
            { key: "latest", href: "/field/visits", label: f.visits.title },
            { key: "waiting", href: "/field/visits?view=waiting", label: t.review.queue.title },
            { key: "decided", href: "/field/visits?view=decided", label: t.review.decided.title },
          ]}
        />
        <div className="mt-4">
          <Filtered
            total={countText(locale, total, capped)}
            fields={[
              { key: "state", kind: "select", label: f.visits.state, options: vocabOptions(t, "field", FIELD_STATES) },
              { key: "district", kind: "select", label: t.requests.cols.district, options: districts },
            ]}
          >
            {rows.length === 0 ? (
              <Empty>{t.common.noResults}</Empty>
            ) : (
              <VisitTable rows={rows} t={t} locale={locale} tall className="mt-4" />
            )}
            <Pager t={t} locale={locale} path="/field/visits" params={flatParams(sp)} page={page} pageSize={size} total={total} capped={capped} />
          </Filtered>
        </div>
      </Panel>
    </Page>
  );
}
