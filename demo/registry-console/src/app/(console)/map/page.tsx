import { MapExplorer } from "@/components/map/map-explorer";
import { Page, PageHeader } from "@/components/ui/page";
import { getDict } from "@/i18n/server";
import { areaCounts } from "@/lib/data/map";

export const dynamic = "force-dynamic";

/** "lat,lng,zoom" inside the country, or null. */
function parseAt(value: string | string[] | undefined) {
  const parts = (Array.isArray(value) ? value[0] : value)?.split(",").map(Number);
  if (!parts || parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [lat, lng, zoom] = parts;
  if (lat < -2 || lat > 4.5 || lng < 5 || lng > 12) return null;
  return { lat, lng, zoom: Math.min(19, Math.max(7, zoom)) };
}

export default async function MapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ t }, areas, sp] = await Promise.all([getDict(), areaCounts(), searchParams]);
  return (
    <Page className="max-w-none lg:max-w-none">
      <PageHeader title={t.map.title} lead={t.map.lead} />
      <MapExplorer areas={areas} initialView={parseAt(sp.at)} />
    </Page>
  );
}
