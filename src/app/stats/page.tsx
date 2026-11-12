import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatPacific, summarize } from "@/lib/analytics";
import { listEvents } from "@/lib/eventsRepo";
import { isStatsAuthorized } from "@/lib/statsAuth";
import { cardClass } from "@/components/styles";

// Always read fresh numbers, and keep this page out of search engines.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FairSplit stats", robots: { index: false, follow: false } };

const GOAL = 200; // Assignment 3: at least 200 real users

/**
 * Private dashboard at /stats?key=<STATS_KEY>. A server component: it reads the
 * events table, rolls it up with summarize(), and sends back finished HTML.
 */
export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string | string[] }>;
}) {
  const { key } = await searchParams;
  const keyValue = Array.isArray(key) ? key[0] : key;
  if (!isStatsAuthorized(keyValue)) notFound();

  const events = await listEvents();
  const { totals, byDay, byChannel } = summarize(events);
  const recent = events.slice(-25).reverse();
  const pct = Math.min(100, Math.round((totals.visitors / GOAL) * 100));
  const engagedPct = Math.min(100, Math.round((totals.engaged / GOAL) * 100));
  const exportHref = `/api/stats/export?key=${encodeURIComponent(keyValue ?? "")}`;

  const th = "px-3 py-2 text-right font-medium";
  const td = "px-3 py-2 text-right tabular-nums";
  const tiles: { label: string; value: number; note: string }[] = [
    { label: "Unique visitors", value: totals.visitors, note: "different browsers that opened the site" },
    { label: "Engaged users", value: totals.engaged, note: "calculated, saved or copied something" },
    { label: "Splits saved", value: totals.splitsSaved, note: "share links created" },
    { label: "Opened a shared link", value: totals.sharedLinkViewers, note: "people who viewed a link someone else made" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">FairSplit stats</h1>
        <a
          href={exportHref}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Download all events (CSV)
        </a>
      </div>

      <section className={`${cardClass} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label}>
              <p className="text-3xl font-bold tabular-nums text-slate-900">{t.value}</p>
              <p className="text-sm font-medium text-slate-700">{t.label}</p>
              <p className="text-xs text-slate-500">{t.note}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-sm text-slate-600">
              <span>Visitors toward the goal of {GOAL}</span>
              <span className="tabular-nums">
                {totals.visitors} / {GOAL}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-sm text-slate-600">
              <span>Engaged users toward {GOAL}</span>
              <span className="tabular-nums">
                {totals.engaged} / {GOAL}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${engagedPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">Where users came from</h2>
        <p className="text-sm text-slate-500">
          Each visitor is credited to the channel of their first visit (the utm_source tag on your link, or the site they
          came from).
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Channel</th>
                <th className={th}>Visitors</th>
                <th className={th}>Engaged</th>
                <th className={th}>Splits saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {byChannel.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                    No data yet.
                  </td>
                </tr>
              )}
              {byChannel.map((c) => (
                <tr key={c.channel}>
                  <td className="px-3 py-2 text-left font-medium text-slate-900">{c.channel}</td>
                  <td className={td}>{c.visitors}</td>
                  <td className={td}>{c.engaged}</td>
                  <td className={td}>{c.saves}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">By day (Pacific time)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Day</th>
                <th className={th}>Active</th>
                <th className={th}>New</th>
                <th className={th}>Total so far</th>
                <th className={th}>Engaged</th>
                <th className={th}>Saves</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {byDay.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    No data yet.
                  </td>
                </tr>
              )}
              {[...byDay].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="px-3 py-2 text-left font-medium text-slate-900">{d.day}</td>
                  <td className={td}>{d.active}</td>
                  <td className={td}>{d.newVisitors}</td>
                  <td className={`${td} font-semibold text-slate-900`}>{d.cumulative}</td>
                  <td className={td}>{d.engaged}</td>
                  <td className={td}>{d.saves}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-slate-900">Latest activity</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Time (PT)</th>
                <th className="px-3 py-2 text-left font-medium">Visitor</th>
                <th className="px-3 py-2 text-left font-medium">Event</th>
                <th className="px-3 py-2 text-left font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                    No activity yet.
                  </td>
                </tr>
              )}
              {recent.map((e, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 text-left tabular-nums text-slate-600">{formatPacific(e.createdAt)}</td>
                  <td className="px-3 py-2 text-left font-mono text-xs text-slate-600">{e.visitorId.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-left font-medium text-slate-900">{e.kind}</td>
                  <td className="px-3 py-2 text-left text-slate-600">{e.detail ?? e.path ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
