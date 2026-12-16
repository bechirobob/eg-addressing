import { search } from "@/lib/data/search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json({ rows: await search(q) }, { headers: { "Cache-Control": "no-store" } });
}
