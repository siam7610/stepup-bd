import { expect, test } from "vitest";
import { cartReducer, type CartItem } from "@/lib/cart";

const item = (over: Partial<CartItem> = {}): CartItem => ({
  variantId: "v1", productSlug: "tee", name: "Tee", variantLabel: "M", image: "/x.svg",
  unitPrice: 650, qty: 1, kind: "IN_STOCK", advancePercent: 30, ...over,
});

test("adding the same variant twice merges the quantity", () => {
  const s = cartReducer(cartReducer([], { type: "add", item: item({ qty: 2 }) }), { type: "add", item: item({ qty: 3 }) });
  expect(s).toHaveLength(1);
  expect(s[0].qty).toBe(5);
});

test("quantity is capped at 20", () => {
  const s = cartReducer([item({ qty: 18 })], { type: "add", item: item({ qty: 5 }) });
  expect(s[0].qty).toBe(20);
  expect(cartReducer(s, { type: "setQty", variantId: "v1", qty: 99 })[0].qty).toBe(20);
});

test("setting quantity to 0 removes the item; remove and clear work", () => {
  const two = [item(), item({ variantId: "v2" })];
  expect(cartReducer(two, { type: "setQty", variantId: "v1", qty: 0 }).map((i) => i.variantId)).toEqual(["v2"]);
  expect(cartReducer(two, { type: "remove", variantId: "v2" }).map((i) => i.variantId)).toEqual(["v1"]);
  expect(cartReducer(two, { type: "clear" })).toEqual([]);
});

test("adding refreshes price and availability from the latest product data", () => {
  const s = cartReducer([item()], { type: "add", item: item({ unitPrice: 700, kind: "PRE_ORDER" }) });
  expect(s[0]).toMatchObject({ unitPrice: 700, kind: "PRE_ORDER", qty: 2 });
});
