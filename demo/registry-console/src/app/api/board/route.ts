import { dailyStats, gateStrips, provincePace, serviceGauges } from "@/lib/data/board";
import { queues } from "@/lib/data/overview";

export const dynamic = "force-dynamic";

/** The overview board's slow-moving figures: province pace, queues, their last 24 hours, the daily statistics and the service dials. */
export async function GET() {
  const [pace, strips, queueRows, stats, gauges] = await Promise.all([provincePace(), gateStrips(), queues(), dailyStats(), serviceGauges()]);
  return Response.json({ now: new Date().toISOString(), pace, strips, queues: queueRows, stats, gauges }, { headers: { "Cache-Control": "no-store" } });
}
