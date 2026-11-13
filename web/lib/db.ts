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
