"use client";

import { useEffect } from "react";
import type { EventKind } from "@/lib/analytics";
import { trackOnce } from "@/lib/track";

/**
 * Drop this into a server-rendered page to record an event when it appears in
 * the browser. (Server components can't run browser code themselves.)
 */
export function TrackOnMount({ kind, splitId }: { kind: EventKind; splitId?: string }) {
  useEffect(() => {
    trackOnce(kind, { splitId });
  }, [kind, splitId]);
  return null;
}
