/**
 * Storage for usage events. Same pattern as splitsRepo.ts: the only file that
 * knows how events look in Postgres. The table is created automatically on first use.
 */
import { getPool } from "./db";
import type { EventInput, EventKind, EventRow } from "./analytics";

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS events (
    id         BIGSERIAL PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    kind       TEXT NOT NULL,
    source     TEXT,
    medium     TEXT,
    campaign   TEXT,
    referrer   TEXT,
    path       TEXT,
    detail     TEXT,
    split_id   TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS events_created_at_idx ON events (created_at);
`;

let schemaReady: Promise<void> | undefined;

function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(CREATE_TABLE)
      .then(() => undefined)
      .catch((err) => {
        schemaReady = undefined; // try again on the next request
        throw err;
      });
  }
  return schemaReady;
}

export async function insertEvent(e: EventInput): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `INSERT INTO events (visitor_id, kind, source, medium, campaign, referrer, path, detail, split_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [e.visitorId, e.kind, e.source, e.medium, e.campaign, e.referrer, e.path, e.detail, e.splitId],
  );
}

/** Newest-capped list of events, returned oldest first. 50,000 is far more than a class project will ever produce. */
export async function listEvents(limit = 50_000): Promise<EventRow[]> {
  await ensureSchema();
  const res = await getPool().query(
    `SELECT visitor_id, kind, source, medium, campaign, referrer, path, detail, split_id, created_at
       FROM (SELECT * FROM events ORDER BY created_at DESC, id DESC LIMIT $1) recent
      ORDER BY created_at ASC, id ASC`,
    [limit],
  );
  return res.rows.map((r) => ({
    visitorId: r.visitor_id as string,
    kind: r.kind as EventKind,
    source: r.source as string | null,
    medium: r.medium as string | null,
    campaign: r.campaign as string | null,
    referrer: r.referrer as string | null,
    path: r.path as string | null,
    detail: r.detail as string | null,
    splitId: r.split_id as string | null,
    createdAt: r.created_at as Date,
  }));
}
