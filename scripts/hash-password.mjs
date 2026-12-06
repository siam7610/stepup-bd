// Usage: node scripts/hash-password.mjs "your-password"
// Prints a bcrypt hash for ADMIN_PASSWORD_HASH.
import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw || pw.length < 8) {
  console.error('Give a password of at least 8 characters: node scripts/hash-password.mjs "your-password"');
  process.exit(1);
}
console.log(bcrypt.hashSync(pw, 12));
