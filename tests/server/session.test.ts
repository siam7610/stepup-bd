import { expect, test } from "vitest";
import { signSession, verifySession } from "@/server/session";

const SECRET = "a-test-secret-that-is-at-least-32-characters";

test("a signed session verifies back to the email", async () => {
  const token = await signSession("owner@stepupbd.com", SECRET);
  expect(await verifySession(token, SECRET)).toEqual({ email: "owner@stepupbd.com" });
});

test("wrong secret, expired and tampered tokens are refused", async () => {
  const token = await signSession("owner@stepupbd.com", SECRET);
  expect(await verifySession(token, "another-secret-that-is-at-least-32-chars")).toBeNull();
  const old = await signSession("owner@stepupbd.com", SECRET, new Date(Date.now() - 8 * 86_400_000));
  expect(await verifySession(old, SECRET)).toBeNull();
  const [h, p, s] = token.split(".");
  expect(await verifySession(`${h}.${p}x.${s}`, SECRET)).toBeNull();
  expect(await verifySession("", SECRET)).toBeNull();
});
