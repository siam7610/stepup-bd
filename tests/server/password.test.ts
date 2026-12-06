import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { hashPassword, verifyPassword } from "@/server/password";

test("a PBKDF2 hash verifies the right password only", async () => {
  const stored = await hashPassword("correct horse battery");
  expect(stored).toMatch(/^pbkdf2\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  expect(await verifyPassword("correct horse battery", stored)).toBe(true);
  expect(await verifyPassword("correct horse batterY", stored)).toBe(false);
});

test("malformed or old bcrypt hashes never verify", async () => {
  expect(await verifyPassword("x", "")).toBe(false);
  expect(await verifyPassword("x", "$2b$12$abcdefghijklmnopqrstuv")).toBe(false);
  expect(await verifyPassword("x", "pbkdf2$abc$def$ghi")).toBe(false);
  expect(await verifyPassword("x", "pbkdf2$99999999$AAAA$AAAA")).toBe(false);
});

test("the hash-password script's output is accepted by the app", async () => {
  const out = execFileSync(process.execPath, ["scripts/hash-password.mjs", "script-made-password"], { encoding: "utf8" }).trim();
  expect(await verifyPassword("script-made-password", out)).toBe(true);
});
