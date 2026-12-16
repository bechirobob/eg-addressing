import { events, heartbeat, liveCounts } from "@/lib/data/live";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const after = Number(new URL(request.url).searchParams.get("after"));
  const since = Number.isSafeInteger(after) && after > 0 ? after : 0;
  const [counts, beat, rows] = await Promise.all([
    liveCounts(),
    heartbeat(),
    // First call: the latest dozen. Later calls: whatever arrived since, capped.
    since ? events("e.id > $1", [since], 40, "desc") : events("true", [], 12, "desc"),
  ]);
  return Response.json(
    {
      now: beat.now,
      heartbeat: beat.heartbeat,
      counts,
      events: rows.map(({ detail: _detail, actorId: _actorId, districtCode: _districtCode, ...event }) => event),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
