import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@/db/client", () => ({ getDb: vi.fn(async () => ({})) }));
vi.mock("@/server/orders", () => ({ expireStaleOrders: vi.fn(async () => 0) }));

beforeEach(() => {
  process.env.CRON_SECRET = "cron-test-secret";
});

test("refuses without the secret", async () => {
  const { GET } = await import("@/app/api/cron/expire/route");
  const res = await GET(new Request("http://x/api/cron/expire"));
  expect(res.status).toBe(401);
  const wrong = await GET(new Request("http://x/api/cron/expire", { headers: { authorization: "Bearer nope" } }));
  expect(wrong.status).toBe(401);
});

test("expires stale orders with the secret", async () => {
  const { GET } = await import("@/app/api/cron/expire/route");
  const res = await GET(new Request("http://x/api/cron/expire", { headers: { authorization: "Bearer cron-test-secret" } }));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ expired: 0 });
});
