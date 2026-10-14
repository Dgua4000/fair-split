-- The app creates this table automatically on first use (see src/lib/splitsRepo.ts).
-- This file documents the schema and lets you create it by hand if you prefer:
--   psql "$DATABASE_URL" -f db/schema.sql

CREATE TABLE IF NOT EXISTS splits (
  id         TEXT PRIMARY KEY,                 -- short random id used in the share link
  input      JSONB NOT NULL,                   -- what the user entered (people, items, weights...)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
