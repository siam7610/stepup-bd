import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth", () => ({
  requireAdmin: vi.fn(async () => { throw new Error("NEXT_REDIRECT"); }),
  logout: vi.fn(),
}));
vi.mock("@/db/client", () => ({ getDb: vi.fn(async () => ({})) }));
vi.mock("@/server/admin", async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const mocked: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(real)) mocked[k] = typeof v === "function" ? vi.fn() : v;
  return mocked;
});
vi.mock("@/server/settings", async (orig) => ({ ...(await orig<object>()), updateSettings: vi.fn(), getSettings: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

test("every admin action refuses when the owner is not signed in", async () => {
  const actions = await import("@/app/admin/actions");
  const admin = await import("@/server/admin");
  const settings = await import("@/server/settings");
  const names = Object.keys(actions).filter((k) => typeof (actions as Record<string, unknown>)[k] === "function");
  expect(names.length).toBeGreaterThanOrEqual(10);
  for (const name of names) {
    const fn = (actions as Record<string, (...a: unknown[]) => Promise<unknown>>)[name];
    await expect(fn("x", "y", "z", "w"), name).rejects.toThrow("NEXT_REDIRECT");
  }
  for (const v of Object.values(admin)) if (vi.isMockFunction(v)) expect(v).not.toHaveBeenCalled();
  expect(settings.updateSettings).not.toHaveBeenCalled();
});
