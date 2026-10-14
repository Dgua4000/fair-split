/**
 * POST /api/splits: validate a split, save it, and return its id.
 *
 * Three checks happen before anything is stored:
 *   1. Is the body valid JSON?
 *   2. Does it have the right shape? (zod)
 *   3. Does the math work? (running the engine catches things like
 *      "this item isn't assigned to anyone")
 */
import { NextResponse } from "next/server";
import { calculate, SplitError } from "@/lib/engine";
import { splitInputSchema } from "@/lib/schema";
import { createSplit } from "@/lib/splitsRepo";

export const runtime = "nodejs"; // `pg` needs Node, not the lightweight Edge runtime

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body must be JSON." }, { status: 400 });
  }

  const parsed = splitInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Some of the details are invalid.",
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 },
    );
  }

  try {
    calculate(parsed.data);
  } catch (err) {
    if (err instanceof SplitError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  try {
    const id = await createSplit(parsed.data);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error("Failed to save split:", err);
    return NextResponse.json({ error: "Could not save the split. Please try again." }, { status: 500 });
  }
}
