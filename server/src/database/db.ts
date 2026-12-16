import pg from "pg";
import { env } from "../config/env.js";

const { Pool } = pg;

function resolveSslConfig(databaseUrl: string): pg.PoolConfig["ssl"] {
  const needsSsl =
    databaseUrl.includes("sslmode=require") ||
    /\.(render\.com|rlwy\.net|railway\.app|neon\.tech|supabase\.co)(:|\/|$)/i.test(databaseUrl);

  return needsSsl ? { rejectUnauthorized: false } : undefined;
}

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: resolveSslConfig(env.DATABASE_URL),
});

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
