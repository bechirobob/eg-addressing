import pg from "pg";

// One pool per server process, made on first use so a build without a database still succeeds,
// and reused across hot reloads in development. The console's role can only read.
const globalForPool = globalThis as unknown as { registryPool?: pg.Pool };

function pool(): pg.Pool {
  if (globalForPool.registryPool) return globalForPool.registryPool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const created = new pg.Pool({
    connectionString,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
    statement_timeout: 8_000,
    application_name: "registry-console",
  });
  created.on("error", (error) => console.error("[db] idle client error", error.message));
  globalForPool.registryPool = created;
  return created;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const result = await pool().query<T>(text, params);
  return result.rows;
}

export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
