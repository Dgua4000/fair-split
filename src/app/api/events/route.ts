/**
 * POST /api/events: record one anonymous usage event.
 * The browser calls this in the background; it never shows anything to the user.
 *   - bots and link-preview fetchers are ignored (answered 204 so they stop retrying)
 *   - the body is validated by parseEventInput before it touches the database
 */
import { isBot, parseEventInput } from "@/lib/analytics";
import { insertEvent } from "@/lib/eventsRepo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (isBot(request.headers.get("user-agent"))) {
    return new Response(null, { status: 204 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }

  const event = parseEventInput(body);
  if (!event) return new Response(null, { status: 400 });

  try {
    await insertEvent(event);
  } catch (err) {
    console.error("Failed to record event:", err);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
