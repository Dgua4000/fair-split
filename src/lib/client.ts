/** Browser-side helper that sends a split to our API and returns its id. */
import type { SplitInput } from "./engine";

export async function saveSplit(input: SplitInput): Promise<string> {
  let res: Response;
  try {
    res = await fetch("/api/splits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Something went wrong saving the split.");
  }
  return data.id as string;
}
