/**
 * GET /api/splits/:id: fetch a saved split together with its calculated result.
 * The share page reads the database directly, so the app itself doesn't need
 * this route; it exists so the data is reachable as a plain JSON API too
 * (handy for demos and for testing with curl).
 */
import { NextResponse } from "next/server";
import { calculate } from "@/lib/engine";
import { getSplit } from "@/lib/splitsRepo";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const split = await getSplit(id);
    if (!split) {
      return NextResponse.json({ error: "Split not found." }, { status: 404 });
    }
    return NextResponse.json({
      id: split.id,
      createdAt: split.createdAt,
      input: split.input,
      result: calculate(split.input),
    });
  } catch (err) {
    console.error("Failed to load split:", err);
    return NextResponse.json({ error: "Could not load the split." }, { status: 500 });
  }
}
