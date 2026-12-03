import "server-only";
import { Pool, type QueryResultRow, types } from "pg";

// Dates stay as 'YYYY-MM-DD' strings: converting to JS Date would shift them by timezone.
types.setTypeParser(1082, (v) => v);

const globalForPg = globalThis as unknown as { pgPool?: Pool };

function pool(): Pool {
  if (!globalForPg.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    // Serverless: keep the pool tiny and let the provider's pooler do the fan-in.
    globalForPg.pgPool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000 });
  }
  return globalForPg.pgPool;
}

/** Always parameterised - never build SQL by concatenating user input. */
export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool().query<T>(text, params);
  return result.rows;
}

export type QueryFn = <T extends QueryResultRow>(text: string, params?: unknown[]) => Promise<T[]>;

/**
 * Run `fn` inside a transaction that is always rolled back. Used to price a visitor's
 * browser-saved transactions with the same warehouse views as stored ones: the rows are
 * inserted, read through the views, and never committed (other sessions never see them).
 */
export async function withRollback<R>(fn: (run: QueryFn) => Promise<R>): Promise<R> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query("set local statement_timeout = '10s'");
    return await fn(async (text, params = []) => (await client.query(text, params)).rows);
  } finally {
    await client.query("rollback").catch(() => undefined);
    client.release();
  }
}
