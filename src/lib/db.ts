/**
 * Database connection. We use `pg`, the standard Postgres driver for Node.
 *
 * A "pool" keeps a few connections open and reuses them, because opening a new
 * connection for every request is slow. In development, Next.js reloads this
 * file whenever you edit code, which would create a new pool each time, so we
 * stash the pool on `globalThis` to reuse it across reloads.
 */
import { Pool } from "pg";

const globalForPg = globalThis as unknown as { __fairSplitPool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.__fairSplitPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
    }
    // `max: 3` keeps us well under free-tier connection limits when
    // serverless functions each open their own pool.
    globalForPg.__fairSplitPool = new Pool({ connectionString, max: 3 });
  }
  return globalForPg.__fairSplitPool;
}
