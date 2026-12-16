import { recordSummary, requestSummary } from "@/lib/data/map";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = Number(params.get("id"));
  const kind = params.get("kind");
  if (!Number.isSafeInteger(id) || id <= 0 || (kind !== "record" && kind !== "request")) return Response.json({ error: "kind and id required" }, { status: 400 });
  const summary = kind === "record" ? await recordSummary(id) : await requestSummary(id);
  if (!summary) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}
