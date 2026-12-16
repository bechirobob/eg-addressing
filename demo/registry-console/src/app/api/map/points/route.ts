import { parseBbox, pointsInBox } from "@/lib/data/map";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const box = parseBbox(new URL(request.url).searchParams.get("bbox"));
  if (!box) return Response.json({ error: "bbox must be west,south,east,north inside the country and at most 0.12 degrees across" }, { status: 400 });
  return Response.json(await pointsInBox(box), { headers: { "Cache-Control": "no-store" } });
}
