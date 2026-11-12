-- The app creates this table automatically on first use (see src/lib/splitsRepo.ts).
-- This file documents the schema and lets you create it by hand if you prefer:
--   psql "$DATABASE_URL" -f db/schema.sql

CREATE TABLE IF NOT EXISTS splits (
  id         TEXT PRIMARY KEY,                 -- short random id used in the share link
  input      JSONB NOT NULL,                   -- what the user entered (people, items, weights...)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Anonymous usage events (see src/lib/eventsRepo.ts); also created automatically.
CREATE TABLE IF NOT EXISTS events (
  id         BIGSERIAL PRIMARY KEY,
  visitor_id TEXT NOT NULL,                    -- random id stored in the visitor's browser
  kind       TEXT NOT NULL,                    -- visit, calculated, split_saved, ...
  source     TEXT,                             -- utm_source
  medium     TEXT,                             -- utm_medium
  campaign   TEXT,                             -- utm_campaign
  referrer   TEXT,                             -- hostname of the referring site
  path       TEXT,
  detail     TEXT,
  split_id   TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_created_at_idx ON events (created_at);
