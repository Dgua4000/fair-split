import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  channelOf,
  eventsToCsv,
  formatPacific,
  isBot,
  parseEventInput,
  summarize,
  type EventKind,
  type EventRow,
} from "./analytics";
import { isStatsAuthorized } from "./statsAuth";

/** Build an event row quickly. `at` is a UTC ISO time. */
function ev(
  visitorId: string,
  kind: EventKind,
  at: string,
  extra: Partial<EventRow> = {},
): EventRow {
  return {
    visitorId,
    kind,
    source: null,
    medium: null,
    campaign: null,
    referrer: null,
    path: "/",
    detail: null,
    splitId: null,
    createdAt: new Date(at),
    ...extra,
  };
}

describe("parseEventInput", () => {
  const good = { visitorId: "abcdef1234567890", kind: "visit" };

  it("accepts a minimal valid event", () => {
    const e = parseEventInput(good);
    assert.equal(e?.visitorId, "abcdef1234567890");
    assert.equal(e?.kind, "visit");
    assert.equal(e?.source, null);
  });

  it("trims, lowercases and caps free-text fields", () => {
    const e = parseEventInput({
      ...good,
      source: "  Instagram ",
      referrer: "L.Instagram.com",
      path: "/s/abc123",
      detail: "x".repeat(500),
    });
    assert.equal(e?.source, "instagram");
    assert.equal(e?.referrer, "l.instagram.com");
    assert.equal(e?.path, "/s/abc123");
    assert.equal(e?.detail?.length, 40);
  });

  it("drops a malformed splitId and a path that doesn't start with /", () => {
    const e = parseEventInput({ ...good, splitId: "no spaces allowed!", path: "evil" });
    assert.equal(e?.splitId, null);
    assert.equal(e?.path, null);
  });

  it("rejects bad input", () => {
    assert.equal(parseEventInput(null), null);
    assert.equal(parseEventInput("hi"), null);
    assert.equal(parseEventInput({ ...good, visitorId: "short" }), null);
    assert.equal(parseEventInput({ ...good, visitorId: "has spaces in it!!" }), null);
    assert.equal(parseEventInput({ ...good, kind: "hack" }), null);
    assert.equal(parseEventInput({ visitorId: good.visitorId }), null);
  });
});

describe("isBot", () => {
  it("flags crawlers, link previews and empty user agents", () => {
    assert.equal(isBot(undefined), true);
    assert.equal(isBot(""), true);
    assert.equal(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)"), true);
    assert.equal(isBot("Mozilla/5.0 (compatible; Discordbot/2.0)"), true);
    assert.equal(isBot("facebookexternalhit/1.1"), true);
    assert.equal(isBot("curl/8.4.0"), true);
  });

  it("lets real browsers through", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      ),
      false,
    );
    assert.equal(
      isBot("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"),
      false,
    );
  });
});

describe("channelOf", () => {
  const base = { source: null, referrer: null, path: "/" };

  it("prefers the utm_source tag", () => {
    assert.equal(channelOf({ ...base, source: "flyer", referrer: "l.instagram.com" }), "flyer");
  });

  it("labels known referrers, including subdomains", () => {
    assert.equal(channelOf({ ...base, referrer: "l.instagram.com" }), "instagram");
    assert.equal(channelOf({ ...base, referrer: "old.reddit.com" }), "reddit");
    assert.equal(channelOf({ ...base, referrer: "t.co" }), "twitter/x");
    assert.equal(channelOf({ ...base, referrer: "www.google.com" }), "google");
  });

  it("does not match lookalike domains", () => {
    assert.equal(channelOf({ ...base, referrer: "foobox.com" }), "foobox.com");
  });

  it("falls back to share-link or direct", () => {
    assert.equal(channelOf({ ...base, path: "/s/abc123" }), "share-link");
    assert.equal(channelOf(base), "direct");
  });
});

describe("summarize", () => {
  // Pacific time is UTC-8 in November, so 2026-11-12T03:00Z is still Nov 11 locally.
  const rows: EventRow[] = [
    // Ana: Instagram, engaged, saves a split on Nov 11 (Pacific)
    ev("ana00000", "visit", "2026-11-11T20:00:00Z", { source: "instagram" }),
    ev("ana00000", "calculated", "2026-11-11T20:01:00Z"),
    ev("ana00000", "split_saved", "2026-11-11T20:02:00Z", { splitId: "split111" }),
    ev("ana00000", "share_opened", "2026-11-11T20:02:01Z", { splitId: "split111", path: "/s/split111" }),
    // Ben: opens Ana's link directly, never acts
    ev("ben00000", "visit", "2026-11-12T03:00:00Z", { path: "/s/split111" }),
    ev("ben00000", "share_opened", "2026-11-12T03:00:01Z", { splitId: "split111", path: "/s/split111" }),
    // Cy: flyer, visits only, next day
    ev("cy000000", "visit", "2026-11-12T18:00:00Z", { source: "flyer" }),
    // Dee: flyer, engaged, next day
    ev("dee00000", "visit", "2026-11-12T19:00:00Z", { source: "flyer" }),
    ev("dee00000", "summary_copied", "2026-11-12T19:05:00Z"),
  ];
  const s = summarize(rows);

  it("counts unique visitors, engaged users and saves", () => {
    assert.equal(s.totals.visitors, 4);
    assert.equal(s.totals.engaged, 2); // Ana and Dee
    assert.equal(s.totals.splitsSaved, 1);
    assert.equal(s.totals.events, 9);
  });

  it("counts shared-link viewers but not the person who created the split", () => {
    assert.equal(s.totals.sharedLinkViewers, 1); // Ben only
  });

  it("groups by Pacific-time day with a running total", () => {
    assert.deepEqual(
      s.byDay.map((d) => [d.day, d.active, d.newVisitors, d.cumulative, d.engaged, d.saves]),
      [
        // Ana + Ben (Ben's 03:00Z event is 7pm Nov 11 Pacific)
        ["2026-11-11", 2, 2, 2, 1, 1],
        ["2026-11-12", 2, 2, 4, 1, 0],
      ],
    );
  });

  it("attributes each visitor to their first-touch channel", () => {
    assert.deepEqual(s.byChannel, [
      { channel: "flyer", visitors: 2, engaged: 1, saves: 0 },
      { channel: "instagram", visitors: 1, engaged: 1, saves: 1 },
      { channel: "share-link", visitors: 1, engaged: 0, saves: 0 },
    ]);
  });

  it("handles no events and unsorted input", () => {
    assert.equal(summarize([]).totals.visitors, 0);
    assert.deepEqual(summarize([]).byDay, []);
    const shuffled = [...rows].reverse();
    assert.deepEqual(summarize(shuffled), s);
  });

  it("does not count a returning visitor twice", () => {
    const again = [...rows, ev("ana00000", "visit", "2026-11-13T18:00:00Z")];
    assert.equal(summarize(again).totals.visitors, 4);
  });
});

describe("eventsToCsv", () => {
  it("writes a header and one line per event, oldest first", () => {
    const csv = eventsToCsv([
      ev("bbbbbbbb", "visit", "2026-11-12T00:00:00Z", { source: "flyer" }),
      ev("aaaaaaaa", "visit", "2026-11-11T00:00:00Z"),
    ]);
    const lines = csv.trim().split("\r\n");
    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith("time_pacific,time_utc,visitor_id,event,channel"));
    assert.ok(lines[1].includes("aaaaaaaa"));
    assert.ok(lines[2].includes("flyer"));
  });

  it("neutralizes spreadsheet formulas and quotes commas", () => {
    const csv = eventsToCsv([
      ev("aaaaaaaa", "visit", "2026-11-11T00:00:00Z", { campaign: "=HYPERLINK(1)", detail: 'a,"b"' }),
    ]);
    assert.ok(csv.includes("'=HYPERLINK(1)"));
    assert.ok(csv.includes('"a,""b"""'));
  });
});

describe("formatPacific", () => {
  it("formats in Pacific time", () => {
    assert.equal(formatPacific(new Date("2026-11-11T20:00:00Z")), "2026-11-11 12:00:00");
    // daylight saving: 2026-07-01 is UTC-7
    assert.equal(formatPacific(new Date("2026-07-01T20:00:00Z")), "2026-07-01 13:00:00");
  });
});

describe("isStatsAuthorized", () => {
  const original = process.env.STATS_KEY;
  afterEach(() => {
    if (original === undefined) delete process.env.STATS_KEY;
    else process.env.STATS_KEY = original;
  });

  it("rejects everything when STATS_KEY is not set", () => {
    delete process.env.STATS_KEY;
    assert.equal(isStatsAuthorized("anything"), false);
    assert.equal(isStatsAuthorized(""), false);
    assert.equal(isStatsAuthorized(undefined), false);
  });

  it("accepts only the exact key", () => {
    process.env.STATS_KEY = "s3cret-key-123";
    assert.equal(isStatsAuthorized("s3cret-key-123"), true);
    assert.equal(isStatsAuthorized("s3cret-key-124"), false);
    assert.equal(isStatsAuthorized("short"), false);
    assert.equal(isStatsAuthorized(null), false);
  });
});
