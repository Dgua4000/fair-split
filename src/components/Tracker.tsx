"use client";

import { useEffect } from "react";
import { applyNoTrackParam, trackOnce } from "@/lib/track";

/**
 * Invisible component placed once in the page layout. When someone lands on the
 * site it records one "visit" per browser session. (Switching pages inside the app
 * doesn't remount it, so it doesn't fire again.)
 */
export function Tracker() {
  useEffect(() => {
    applyNoTrackParam();
    trackOnce("visit");
  }, []);
  return null;
}
