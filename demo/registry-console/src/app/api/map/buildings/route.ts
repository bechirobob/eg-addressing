import { buildingsInBox, parseBbox } from "@/lib/data/map";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const box = parseBbox(new URL(request.url).searchParams.get("bbox"), 0.02);
  if (!box) return Response.json({ error: "bbox must be west,south,east,north inside the country and at most 0.02 degrees across" }, { status: 400 });
  return Response.json({ buildings: await buildingsInBox(box) }, { headers: { "Cache-Control": "public, max-age=60" } });
}
