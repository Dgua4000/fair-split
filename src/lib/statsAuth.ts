/**
 * The /stats page and CSV export are private. You open them with ?key=<STATS_KEY>,
 * where STATS_KEY is an environment variable you choose (set it in Vercel).
 * If STATS_KEY isn't set at all, nobody can open them.
 */
import { timingSafeEqual } from "node:crypto";

export function isStatsAuthorized(key: string | null | undefined): boolean {
  const expected = process.env.STATS_KEY;
  if (!expected || !key) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  // timingSafeEqual needs equal lengths; comparing in constant time avoids leaking the key by timing
  return a.length === b.length && timingSafeEqual(a, b);
}
