import { describe, expect, test } from "vitest";
import { count, eq } from "drizzle-orm";
import { orders, products, variants } from "@/db/schema";
import { CheckoutError, expireStaleOrders, placeOrder, trackOrder } from "@/server/orders";
import { checkout, getVariant, seededDb, trx, variantOf } from "./helpers";

const NOW = new Date("2026-12-06T10:00:00Z");
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

describe("placeOrder", () => {
  test("COD in-stock order is confirmed, takes stock and pays nothing now", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 2 }] }), NOW);
    expect(orderNumber).toBe("SUB-10001");
    const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    expect(o.status).toBe("CONFIRMED");
    expect(o.payNow).toBe(0);
    expect(o.total).toBe(1360);
    expect((await getVariant(db, variant.id)).stock).toBe(8);
  });

  test("order numbers count up", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW);
    const second = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW);
    expect(second.orderNumber).toBe("SUB-10002");
  });

  test("prices come from the database and are snapshotted on the order", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const first = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW);
    await db.update(products).set({ price: 700 }).where(eq(products.id, product.id));
    const second = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW);
    const a = await trackOrder(db, first.orderNumber, "01712345678");
    const b = await trackOrder(db, second.orderNumber, "01712345678");
    expect(a?.items[0].unitPrice).toBe(650);
    expect(b?.items[0].unitPrice).toBe(700);
  });

  test("out of stock rolls back and names the variant", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    await db.update(variants).set({ stock: 1 }).where(eq(variants.id, variant.id));
    await expect(placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 2 }] }), NOW)).rejects.toMatchObject({
      code: "OUT_OF_STOCK", details: [{ variantId: variant.id }],
    });
    expect((await getVariant(db, variant.id)).stock).toBe(1);
    expect((await db.select({ n: count() }).from(orders))[0].n).toBe(0);
  });

  test("pre-order needs online payment", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    await expect(placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW)).rejects.toMatchObject({
      code: "ADVANCE_REQUIRES_ONLINE_PAYMENT",
    });
  });

  test("pre-order with bKash reserves a slot, pays the advance and expires in 24h", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "nova-x5-smartphone", "Ocean Blue");
    const { orderNumber } = await placeOrder(
      db,
      checkout({ method: "BKASH", zone: "OUTSIDE_DHAKA", lines: [{ variantId: variant.id, qty: 1 }],
        payment: { senderNumber: "01811111111", trxId: trx() } }),
      NOW,
    );
    const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    expect(o.status).toBe("PENDING_VERIFICATION");
    expect(o.payNow).toBe(9500);
    expect(o.expiresAt?.toISOString()).toBe(hours(24).toISOString());
    expect((await getVariant(db, variant.id)).preorderReserved).toBe(1);
  });

  test("online payment requires a transaction id", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    await expect(
      placeOrder(db, checkout({ method: "NAGAD", lines: [{ variantId: variant.id, qty: 1 }] }), NOW),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  test("two customers racing for the last pre-order slots never exceed the limit", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "nova-x5-smartphone", "Midnight Black");
    await db.update(variants).set({ preorderReserved: 18 }).where(eq(variants.id, variant.id));
    const attempt = () =>
      placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 2 }],
        payment: { senderNumber: "01811111111", trxId: trx() } }), NOW);
    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "PREORDER_LIMIT" });
    expect((await getVariant(db, variant.id)).preorderReserved).toBe(20);
  });

  test("double submit with the same checkoutId creates one order", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "L");
    const input = checkout({ lines: [{ variantId: variant.id, qty: 1 }] });
    const [a, b] = await Promise.all([placeOrder(db, input, NOW), placeOrder(db, input, NOW)]);
    expect(a.orderNumber).toBe(b.orderNumber);
    expect((await db.select({ n: count() }).from(orders))[0].n).toBe(1);
    expect((await getVariant(db, variant.id)).stock).toBe(9);
  });

  test("a reused transaction id is refused and the second order is not created", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "S");
    const payment = { senderNumber: "01811111111", trxId: "AB12CD34EF" };
    await placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 1 }], payment }), NOW);
    await expect(
      placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 1 }], payment }), NOW),
    ).rejects.toMatchObject({ code: "DUPLICATE_TRX" });
    expect((await db.select({ n: count() }).from(orders))[0].n).toBe(1);
    expect((await getVariant(db, variant.id)).stock).toBe(9);
  });

  test("inactive products are unavailable", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "oversized-cotton-tee", "S");
    await db.update(products).set({ isActive: false }).where(eq(products.id, product.id));
    await expect(placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW)).rejects.toBeInstanceOf(
      CheckoutError,
    );
  });

  test("invalid phone is refused", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "S");
    await expect(
      placeOrder(db, checkout({ phone: "12345", lines: [{ variantId: variant.id, qty: 1 }] }), NOW),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("trackOrder", () => {
  test("finds the order with the phone in another format and hides it from a wrong phone", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "S");
    const { orderNumber } = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), NOW);
    const found = await trackOrder(db, orderNumber, "+880 1712-345678");
    expect(found?.statusLabel).toBe("Confirmed");
    expect(found?.events).toHaveLength(1);
    expect(await trackOrder(db, orderNumber, "01799999999")).toBeNull();
    expect(await trackOrder(db, "SUB-99999", "01712345678")).toBeNull();
  });
});

describe("expireStaleOrders", () => {
  test("expires unverified online orders after 24h and releases stock and reservations", async () => {
    const db = await seededDb();
    const tee = (await variantOf(db, "oversized-cotton-tee", "S")).variant;
    const phone = (await variantOf(db, "nova-x5-smartphone", "Ocean Blue")).variant;
    const { orderNumber } = await placeOrder(
      db,
      checkout({ method: "BKASH", lines: [{ variantId: tee.id, qty: 2 }, { variantId: phone.id, qty: 1 }],
        payment: { senderNumber: "01811111111", trxId: trx() } }),
      NOW,
    );
    expect(await expireStaleOrders(db, hours(23))).toBe(0);
    expect(await expireStaleOrders(db, hours(25))).toBe(1);
    const view = await trackOrder(db, orderNumber, "01712345678");
    expect(view?.status).toBe("EXPIRED");
    expect((await getVariant(db, tee.id)).stock).toBe(10);
    expect((await getVariant(db, phone.id)).preorderReserved).toBe(0);
  });
});

describe("price shown vs price charged", () => {
  test("an order is refused if the price changed after the customer saw it", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "oversized-cotton-tee", "M");
    await db.update(products).set({ price: 900 }).where(eq(products.id, product.id));
    const err = await placeOrder(
      db, checkout({ lines: [{ variantId: variant.id, qty: 1 }], expectedTotal: 710, expectedPayNow: 0 }), NOW,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(CheckoutError);
    expect(err.code).toBe("PRICE_CHANGED");
    expect((await getVariant(db, variant.id)).stock).toBe(10);
    expect((await db.select({ n: count() }).from(orders))[0].n).toBe(0);
  });

  test("an order goes through when the expected amounts match", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(
      db, checkout({ lines: [{ variantId: variant.id, qty: 1 }], expectedTotal: 710, expectedPayNow: 0 }), NOW,
    );
    expect(orderNumber).toBe("SUB-10001");
  });
});
