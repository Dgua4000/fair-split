/**
 * The "repository": the only file that knows how splits are stored in Postgres.
 * The rest of the app just calls createSplit() and getSplit().
 *
 * What we store: the INPUT the person entered (people, items, weights...).
 * We do not store the calculated answer. When a saved link is opened, the
 * engine recalculates it, so the answer can never disagree with the input.
 */
import { randomBytes } from "node:crypto";
import { getPool } from "./db";
import { splitInputSchema, type ParsedSplitInput } from "./schema";

// Same statement as db/schema.sql. Running it on first use means there is no
// separate "set up the database" step: the table just appears.
const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS splits (
    id         TEXT PRIMARY KEY,
    input      JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;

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

/** Short, URL-safe, unguessable id such as "k3J9xQ_a". */
function newId(): string {
  return randomBytes(6).toString("base64url");
}

const ID_PATTERN = /^[A-Za-z0-9_-]{6,32}$/;

export interface StoredSplit {
  id: string;
  input: ParsedSplitInput;
  createdAt: Date;
}

/** Save a split and return its id (used to build the shareable link). */
export async function createSplit(input: ParsedSplitInput): Promise<string> {
  await ensureSchema();
  const pool = getPool();

  // Collisions are astronomically unlikely, but retrying costs nothing.
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = newId();
    const res = await pool.query(
      "INSERT INTO splits (id, input) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING",
      [id, JSON.stringify(input)],
    );
    if (res.rowCount === 1) return id;
  }
  throw new Error("Could not generate a unique id for the split.");
}

/** Load a split by id, or null if it doesn't exist. */
export async function getSplit(id: string): Promise<StoredSplit | null> {
  if (!ID_PATTERN.test(id)) return null;
  await ensureSchema();

  const res = await getPool().query("SELECT input, created_at FROM splits WHERE id = $1", [id]);
  if (res.rowCount === 0) return null;

  // Re-validate what came out of the database instead of trusting it blindly.
  const parsed = splitInputSchema.safeParse(res.rows[0].input);
  if (!parsed.success) return null;
  return { id, input: parsed.data, createdAt: res.rows[0].created_at as Date };
}
