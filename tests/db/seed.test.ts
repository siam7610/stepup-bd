import { expect, test } from "vitest";
import { count } from "drizzle-orm";
import { createTestDb } from "@/db/client";
import { seed } from "@/db/seed";
import { batches, categories, products, settings, variants } from "@/db/schema";

test("seed creates the sample catalog and is idempotent", async () => {
  const db = await createTestDb();
  await seed(db);
  await seed(db);
  const [[c], [p], [b], [s], [v]] = await Promise.all([
    db.select({ n: count() }).from(categories),
    db.select({ n: count() }).from(products),
    db.select({ n: count() }).from(batches),
    db.select({ n: count() }).from(settings),
    db.select({ n: count() }).from(variants),
  ]);
  expect(c.n).toBe(5);
  expect(p.n).toBe(12);
  expect(b.n).toBe(1);
  expect(s.n).toBe(1);
  expect(v.n).toBeGreaterThanOrEqual(12);
});

test("seed has five pre-order products on the open batch, one at 50% with a limit of 20", async () => {
  const db = await createTestDb();
  await seed(db);
  const all = await db.select().from(products);
  const pre = all.filter((p) => p.availability === "PRE_ORDER");
  expect(pre).toHaveLength(5);
  expect(pre.every((p) => p.batchId)).toBe(true);
  const fifty = pre.filter((p) => p.advancePercent === 50);
  expect(fifty).toHaveLength(1);
  const vs = await db.select().from(variants);
  expect(vs.filter((v) => v.productId === fifty[0].id).every((v) => v.preorderLimit === 20)).toBe(true);
});
