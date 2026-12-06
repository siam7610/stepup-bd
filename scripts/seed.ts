// Adds the sample catalog to an empty database (local or Neon).
import { getDb } from "../src/db/client";
import { seed } from "../src/db/seed";

getDb()
  .then((db) => seed(db))
  .then(() => { console.log("Seed complete"); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
