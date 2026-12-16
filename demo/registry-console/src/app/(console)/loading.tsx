import { Page } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { getDict } from "@/i18n/server";

// Shown the moment a link is followed, in the shape of a page: title, lead, a row of figures and a table.
export default async function ConsoleLoading() {
  const { t } = await getDict();
  return (
    <Page>
      <div role="status" aria-busy="true">
        <span className="sr-only">{t.common.loading}</span>
        <Skeleton className="h-9 w-56 lg:h-10" />
        <Skeleton className="mt-3 h-5 w-full max-w-[34rem]" />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-[var(--radius-md)] border border-line p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-8 w-32" />
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-[var(--radius-md)] border border-line p-5 sm:p-6">
          <Skeleton className="h-5 w-48" />
          <div className="mt-6 grid gap-4">
            {[92, 74, 58, 81, 40, 66, 77].map((w, i) => (
              <Skeleton key={i} className="h-4" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}
