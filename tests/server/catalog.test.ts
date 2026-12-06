import { expect, test } from "vitest";
import { getActiveBatch, getProductBySlug, listCategories, listProducts } from "@/server/catalog";
import { seededDb } from "./helpers";

test("filters by availability", async () => {
  const db = await seededDb();
  const r = await listProducts(db, { availability: "PRE_ORDER" });
  expect(r.total).toBe(5);
  expect(r.items.every((p) => p.availability === "PRE_ORDER")).toBe(true);
});

test("search is case-insensitive on name", async () => {
  const db = await seededDb();
  const r = await listProducts(db, { q: "SNEAKER" });
  expect(r.items.map((p) => p.slug)).toEqual(["airstride-running-sneakers"]);
});

test("filters by category slug and sorts by price", async () => {
  const db = await seededDb();
  const r = await listProducts(db, { category: "computer-parts", sort: "price_asc" });
  expect(r.items.map((p) => p.price)).toEqual([590, 2350, 6990]);
});

test("product detail has effective advance percent and pre-order remaining", async () => {
  const db = await seededDb();
  const phone = await getProductBySlug(db, "nova-x5-smartphone");
  expect(phone?.effectiveAdvancePercent).toBe(50);
  expect(phone?.variants[0].preorderRemaining).toBe(20);
  expect(phone?.batch?.code).toBe("CN-JAN27");
  const shoe = await getProductBySlug(db, "airstride-running-sneakers");
  expect(shoe?.effectiveAdvancePercent).toBe(30);
  expect(shoe?.variants[0].preorderRemaining).toBeNull();
  expect(await getProductBySlug(db, "nope")).toBeNull();
});

test("categories and active batch", async () => {
  const db = await seededDb();
  expect((await listCategories(db)).map((c) => c.slug)).toEqual([
    "shoes", "clothes", "gadgets", "smartphones", "computer-parts",
  ]);
  expect((await getActiveBatch(db))?.code).toBe("CN-JAN27");
});
