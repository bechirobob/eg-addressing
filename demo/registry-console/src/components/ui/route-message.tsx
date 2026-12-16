import type { ReactNode } from "react";
import { Page, PageHeader } from "@/components/ui/page";

/** Full-page message for an error or a missing page, on the same column and header lines as every dashboard page. */
export function RouteMessage({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <Page>
      <div role="alert" className="max-w-[64ch]">
        <PageHeader title={title} lead={body} />
        <div className="mt-6 flex flex-wrap gap-2">{children}</div>
      </div>
    </Page>
  );
}
