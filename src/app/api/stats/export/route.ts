/**
 * GET /api/stats/export?key=...: download every recorded event as a CSV file.
 * Open it in Excel or Google Sheets as proof of user activity for the demo.
 */
import { eventsToCsv } from "@/lib/analytics";
import { listEvents } from "@/lib/eventsRepo";
import { isStatsAuthorized } from "@/lib/statsAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!isStatsAuthorized(key)) {
    return new Response("Not found", { status: 404 }); // 404 rather than 401, so the page doesn't advertise itself
  }

  try {
    const csv = eventsToCsv(await listEvents());
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="fairsplit-events.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Failed to export events:", err);
    return new Response("Could not export events.", { status: 500 });
  }
}
