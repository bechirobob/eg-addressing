import { areaCounts } from "@/lib/data/map";

export const dynamic = "force-dynamic";

export async function GET() {
  const areas = await areaCounts();
  return Response.json({ areas }, { headers: { "Cache-Control": "public, max-age=30" } });
}
