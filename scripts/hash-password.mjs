// Usage: node scripts/hash-password.mjs "your-password"
// Prints a PBKDF2 hash for ADMIN_PASSWORD_HASH (same format as src/server/password.ts).
import { pbkdf2Sync, randomBytes } from "node:crypto";

const ITERATIONS = 100_000; // Cloudflare Workers' maximum for PBKDF2

const pw = process.argv[2];
if (!pw || pw.length < 8) {
  console.error('Give a password of at least 8 characters: node scripts/hash-password.mjs "your-password"');
  process.exit(1);
}
const salt = randomBytes(16);
const hash = pbkdf2Sync(pw, salt, ITERATIONS, 32, "sha256");
console.log(`pbkdf2$${ITERATIONS}$${salt.toString("base64")}$${hash.toString("base64")}`);
