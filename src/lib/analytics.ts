/**
 * Usage analytics: the pure logic (no database, no browser), so it can be tested.
 *
 * The idea: every browser gets a random anonymous id. The app reports small
 * "events" (visited, calculated something, saved, copied...) tagged with that id
 * and where the visitor came from (UTM tag or referrer). This file turns a pile
 * of events into the numbers the Assignment 3 demo needs: how many unique people
 * showed up, how many actually used the app, and which channel brought them.
 *
 * We never store names, emails or IP addresses.
 */

export const APP_TZ = "America/Los_Angeles";

export const EVENT_KINDS = [
  "visit", // landed on the site (once per browser session)
  "calculated", // got a valid result from a calculator (once per session)
  "example_loaded", // clicked "Try an example"
  "split_saved", // saved a split and got a share link
  "summary_copied", // clicked "Copy summary"
  "link_copied", // clicked "Copy link"
  "share_opened", // opened a /s/<id> share page
] as const;

export type EventKind = (typeof EVENT_KINDS)[number];

/** Actions that show a person really used the app, not just loaded the page. */
export const ENGAGED_KINDS: readonly EventKind[] = [
  "calculated",
  "example_loaded",
  "split_saved",
  "summary_copied",
  "link_copied",
];

export interface EventInput {
  visitorId: string;
  kind: EventKind;
  source: string | null; // utm_source
  medium: string | null; // utm_medium
  campaign: string | null; // utm_campaign
  referrer: string | null; // hostname only, e.g. "l.instagram.com"
  path: string | null;
  detail: string | null;
  splitId: string | null;
}

export interface EventRow extends EventInput {
  createdAt: Date;
}

// ------------------------------------------------------------- validation ----

const VISITOR_ID = /^[A-Za-z0-9_-]{8,64}$/;
const SPLIT_ID = /^[A-Za-z0-9_-]{6,32}$/;

function clip(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed.slice(0, max);
}

/**
 * Check an untrusted request body and turn it into a clean EventInput,
 * or return null if it isn't a valid event. Free-text fields are length-capped.
 */
export function parseEventInput(body: unknown): EventInput | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;

  if (typeof b.visitorId !== "string" || !VISITOR_ID.test(b.visitorId)) return null;
  if (typeof b.kind !== "string" || !(EVENT_KINDS as readonly string[]).includes(b.kind)) return null;

  const path = clip(b.path, 120);
  const splitId = clip(b.splitId, 32);
  return {
    visitorId: b.visitorId,
    kind: b.kind as EventKind,
    source: clip(b.source, 60)?.toLowerCase() ?? null,
    medium: clip(b.medium, 60)?.toLowerCase() ?? null,
    campaign: clip(b.campaign, 60)?.toLowerCase() ?? null,
    referrer: clip(b.referrer, 100)?.toLowerCase() ?? null,
    path: path !== null && path.startsWith("/") ? path : null,
    detail: clip(b.detail, 40),
    splitId: splitId !== null && SPLIT_ID.test(splitId) ? splitId : null,
  };
}

/** Link-preview fetchers, crawlers and scripts shouldn't count as users. */
const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|vercel-|curl|wget|python-requests|node-fetch|axios/i;

export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.trim() === "") return true;
  return BOT_PATTERN.test(userAgent);
}

// ------------------------------------------------------------ attribution ----

const REFERRER_LABELS: [domain: string, label: string][] = [
  ["instagram.com", "instagram"],
  ["reddit.com", "reddit"],
  ["discord.com", "discord"],
  ["discord.gg", "discord"],
  ["facebook.com", "facebook"],
  ["fb.com", "facebook"],
  ["t.co", "twitter/x"],
  ["twitter.com", "twitter/x"],
  ["x.com", "twitter/x"],
  ["linkedin.com", "linkedin"],
  ["lnkd.in", "linkedin"],
  ["tiktok.com", "tiktok"],
  ["youtube.com", "youtube"],
  ["groupme.com", "groupme"],
  ["slack.com", "slack"],
  ["google.com", "google"],
  ["bing.com", "bing"],
  ["duckduckgo.com", "duckduckgo"],
  ["github.com", "github"],
];

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith("." + domain);
}

/**
 * Which marketing channel does this event belong to?
 *   1. an explicit ?utm_source=... tag wins (that's how our own links are labeled)
 *   2. otherwise the site the visitor came from (referrer)
 *   3. otherwise "share-link" (landed straight on a /s/<id> page) or "direct"
 */
export function channelOf(e: Pick<EventInput, "source" | "referrer" | "path">): string {
  if (e.source) return e.source;
  if (e.referrer) {
    const host = e.referrer.replace(/^www\./, "");
    const hit = REFERRER_LABELS.find(([domain]) => hostMatches(host, domain));
    return hit ? hit[1] : host;
  }
  return e.path?.startsWith("/s/") ? "share-link" : "direct";
}

// ---------------------------------------------------------------- summary ----

export interface DayRow {
  day: string; // YYYY-MM-DD in Pacific time
  active: number; // unique visitors with any activity that day
  newVisitors: number; // visitors seen for the first time that day
  cumulative: number; // total unique visitors up to and including that day
  engaged: number; // unique visitors who took an engaged action that day
  saves: number; // splits saved that day
}

export interface ChannelRow {
  channel: string;
  visitors: number;
  engaged: number;
  saves: number;
}

export interface Summary {
  totals: {
    visitors: number; // unique anonymous browsers
    engaged: number; // of those, how many took an engaged action
    splitsSaved: number;
    sharedLinkViewers: number; // unique visitors who opened a link someone ELSE created
    events: number;
  };
  byDay: DayRow[];
  byChannel: ChannelRow[];
}

export function dayKey(date: Date, tz: string = APP_TZ): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** "2026-11-11 16:37:05" in Pacific time. */
export function formatPacific(date: Date, tz: string = APP_TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/**
 * Roll a list of events up into the numbers for the demo.
 * A visitor's channel is decided by their FIRST event (first touch), so someone
 * who arrives from Instagram and returns later directly still counts for Instagram.
 */
export function summarize(rows: EventRow[], tz: string = APP_TZ): Summary {
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const engagedKinds = new Set<EventKind>(ENGAGED_KINDS);

  const visitors = new Map<string, { channel: string; engaged: boolean; saves: number }>();
  const days = new Map<
    string,
    { active: Set<string>; fresh: Set<string>; engaged: Set<string>; saves: number }
  >();
  const savedBy = new Map<string, string>(); // splitId -> visitor who created it
  const shareOpens: { visitorId: string; splitId: string | null }[] = [];

  for (const e of sorted) {
    const day = dayKey(e.createdAt, tz);
    let d = days.get(day);
    if (!d) {
      d = { active: new Set(), fresh: new Set(), engaged: new Set(), saves: 0 };
      days.set(day, d);
    }

    let v = visitors.get(e.visitorId);
    if (!v) {
      v = { channel: channelOf(e), engaged: false, saves: 0 };
      visitors.set(e.visitorId, v);
      d.fresh.add(e.visitorId);
    }

    d.active.add(e.visitorId);
    if (engagedKinds.has(e.kind)) {
      v.engaged = true;
      d.engaged.add(e.visitorId);
    }
    if (e.kind === "split_saved") {
      v.saves += 1;
      d.saves += 1;
      if (e.splitId) savedBy.set(e.splitId, e.visitorId);
    }
    if (e.kind === "share_opened") shareOpens.push({ visitorId: e.visitorId, splitId: e.splitId });
  }

  // The person who saves a split is sent to its share page; that isn't "someone
  // else opening a shared link", so leave the creator out of this number.
  const sharedViewers = new Set<string>();
  for (const s of shareOpens) {
    if (s.splitId && savedBy.get(s.splitId) === s.visitorId) continue;
    sharedViewers.add(s.visitorId);
  }

  let running = 0;
  const byDay: DayRow[] = [...days.keys()].sort().map((day) => {
    const d = days.get(day)!;
    running += d.fresh.size;
    return {
      day,
      active: d.active.size,
      newVisitors: d.fresh.size,
      cumulative: running,
      engaged: d.engaged.size,
      saves: d.saves,
    };
  });

  const channels = new Map<string, ChannelRow>();
  for (const v of visitors.values()) {
    const row = channels.get(v.channel) ?? { channel: v.channel, visitors: 0, engaged: 0, saves: 0 };
    row.visitors += 1;
    if (v.engaged) row.engaged += 1;
    row.saves += v.saves;
    channels.set(v.channel, row);
  }
  const byChannel = [...channels.values()].sort(
    (a, b) => b.visitors - a.visitors || a.channel.localeCompare(b.channel),
  );

  let engaged = 0;
  let splitsSaved = 0;
  for (const v of visitors.values()) {
    if (v.engaged) engaged += 1;
    splitsSaved += v.saves;
  }

  return {
    totals: {
      visitors: visitors.size,
      engaged,
      splitsSaved,
      sharedLinkViewers: sharedViewers.size,
      events: rows.length,
    },
    byDay,
    byChannel,
  };
}

// -------------------------------------------------------------------- CSV ----

/** One CSV cell. Values like "=SUM(...)" get a leading ' so Excel/Sheets won't run them as formulas. */
function csvCell(value: string | null): string {
  if (value === null) return "";
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function eventsToCsv(rows: EventRow[], tz: string = APP_TZ): string {
  const header = [
    "time_pacific",
    "time_utc",
    "visitor_id",
    "event",
    "channel",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "referrer",
    "path",
    "detail",
    "split_id",
  ];
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const lines = [header.join(",")];
  for (const e of sorted) {
    lines.push(
      [
        formatPacific(e.createdAt, tz),
        e.createdAt.toISOString(),
        e.visitorId,
        e.kind,
        channelOf(e),
        e.source,
        e.medium,
        e.campaign,
        e.referrer,
        e.path,
        e.detail,
        e.splitId,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
