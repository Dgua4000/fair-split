/**
 * Browser-side tracking helper. Imported only by client components.
 *
 * Two rules it follows:
 *  1. Tracking must NEVER break the app. Every browser API call is wrapped in
 *     try/catch (private windows can block localStorage, for example) and a
 *     failed request is silently ignored.
 *  2. It's anonymous. The "visitor id" is a random string kept in this browser's
 *     localStorage. It isn't linked to a name, email or IP address.
 *
 * To keep your OWN testing out of the numbers, open the site once with
 * ?notrack=1 on each of your browsers/devices (and ?notrack=0 to turn it back on).
 */
import type { EventKind } from "./analytics";

const VISITOR_KEY = "fs_vid";
const IGNORE_KEY = "fs_ignore";

let memoryId: string | null = null; // used only if localStorage is unavailable

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID().replace(/-/g, "");
    }
  } catch {
    // fall through to the simple version
  }
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10))
    .join("")
    .padEnd(32, "0")
    .slice(0, 32);
}

export function getVisitorId(): string {
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomId();
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    if (!memoryId) memoryId = randomId();
    return memoryId;
  }
}

function trackingDisabled(): boolean {
  try {
    return window.localStorage.getItem(IGNORE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Honor ?notrack=1 / ?notrack=0 in the address bar. */
export function applyNoTrackParam(): void {
  try {
    const flag = new URLSearchParams(window.location.search).get("notrack");
    if (flag === "1") window.localStorage.setItem(IGNORE_KEY, "1");
    else if (flag === "0") window.localStorage.removeItem(IGNORE_KEY);
  } catch {
    // ignore
  }
}

export interface TrackOptions {
  detail?: string;
  splitId?: string;
}

/** Send one event to our own /api/events endpoint. Fire-and-forget. */
export function track(kind: EventKind, opts: TrackOptions = {}): void {
  if (typeof window === "undefined" || trackingDisabled()) return;
  try {
    const params = new URLSearchParams(window.location.search);

    // Keep only the hostname of the referring site (e.g. "l.instagram.com"), not the full URL.
    let referrer: string | undefined;
    if (document.referrer) {
      const host = new URL(document.referrer).hostname;
      if (host !== window.location.hostname) referrer = host;
    }

    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true, // lets the request finish even if the page navigates away right after
      body: JSON.stringify({
        visitorId: getVisitorId(),
        kind,
        source: params.get("utm_source") ?? undefined,
        medium: params.get("utm_medium") ?? undefined,
        campaign: params.get("utm_campaign") ?? undefined,
        referrer,
        path: window.location.pathname,
        detail: opts.detail,
        splitId: opts.splitId,
      }),
    }).catch(() => {});
  } catch {
    // analytics must never break the app
  }
}

/** Like track(), but only once per browser session for the same kind (and split). */
export function trackOnce(kind: EventKind, opts: TrackOptions = {}): void {
  if (typeof window === "undefined") return;
  const key = `fs_once_${kind}:${opts.splitId ?? ""}`;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // if sessionStorage is blocked we may send duplicates, which is acceptable
  }
  track(kind, opts);
}
