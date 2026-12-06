// Applies migrations. Local embedded DB when DATABASE_URL is unset, otherwise Neon.
import { getDb } from "../src/db/client";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || url.startsWith("pglite:")) {
    await getDb(); // opens, migrates and seeds the local database
    console.log("Local database ready in .data/pglite");
    return;
  }
  const { Pool } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
  const pool = new Pool({ connectionString: url });
  await migrate(drizzle({ client: pool }), { migrationsFolder: "drizzle" });
  await pool.end();
  console.log("Migrations applied");
}
main().catch((e) => { console.error(e); process.exit(1); });
