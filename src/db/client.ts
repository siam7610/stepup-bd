import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Anything that can run queries: the database or an open transaction. */
export type Executor = Db | Tx;

const MIGRATIONS = "drizzle";

async function openPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) {
    const { mkdirSync } = await import("node:fs");
    const { dirname } = await import("node:path");
    mkdirSync(dirname(dataDir), { recursive: true });
  }
  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Db;
}

/** Fresh in-memory database with migrations applied. For tests. */
export function createTestDb(): Promise<Db> {
  return openPglite();
}

const globalForDb = globalThis as unknown as { __stepupDevDb?: Promise<Db> };

/**
 * DATABASE_URL unset or "pglite:<dir>": embedded Postgres on disk (local dev), migrated and
 * seeded automatically. Otherwise: Neon over WebSockets (a new pool per call, which is how
 * Cloudflare Workers want it).
 */
export async function getDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url || url.startsWith("pglite:")) {
    globalForDb.__stepupDevDb ??= (async () => {
      const dir = url ? url.slice("pglite:".length) : "./.data/pglite";
      const db = await openPglite(dir);
      const { seed } = await import("./seed");
      await seed(db);
      return db;
    })();
    return globalForDb.__stepupDevDb;
  }
  const { Pool } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  return drizzle({ client: new Pool({ connectionString: url }), schema }) as unknown as Db;
}
