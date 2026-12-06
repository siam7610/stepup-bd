import { describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { batches, orders, payments, products } from "@/db/schema";
import {
  dashboardStats, getBatchArrivalSheet, receiveBatch, rejectPayment, setOrderStatus, upsertProduct, verifyPayment,
} from "@/server/admin";
import { placeOrder, resubmitPayment, trackOrder } from "@/server/orders";
import { getSettings, updateSettings } from "@/server/settings";
import { checkout, getVariant, seededDb, trx, variantOf } from "./helpers";

const T0 = new Date("2026-12-06T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

async function paymentOf(db: Db, orderNumber: string) {
  const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
  const [p] = await db.select().from(payments).where(eq(payments.orderId, o.id));
  return { order: o, payment: p };
}
async function orderRow(db: Db, orderNumber: string) {
  const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
  return o;
}

async function verifiedPreOrder(db: Db, variantId: string, qty: number, when: Date, extra: { variantId: string; qty: number }[] = []) {
  const { orderNumber } = await placeOrder(
    db,
    checkout({ method: "BKASH", lines: [{ variantId, qty }, ...extra], payment: { senderNumber: "01811111111", trxId: trx() } }),
    when,
  );
  await verifyPayment(db, (await paymentOf(db, orderNumber)).payment.id);
  return orderNumber;
}

describe("payment verification", () => {
  test("verifying a pre-order payment moves it to waiting for shipment", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    const n = await verifiedPreOrder(db, variant.id, 1, T0);
    const o = await orderRow(db, n);
    expect(o.status).toBe("WAITING_FOR_SHIPMENT");
    expect(o.amountPaid).toBe(735);
    expect(o.expiresAt).toBeNull();
  });

  test("verifying an in-stock online payment confirms the order", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const n = await verifiedPreOrder(db, variant.id, 1, T0);
    expect((await orderRow(db, n)).status).toBe("CONFIRMED");
  });

  test("rejecting lets the customer resubmit within the window", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(
      db,
      checkout({ method: "NAGAD", lines: [{ variantId: variant.id, qty: 1 }], payment: { senderNumber: "01811111111", trxId: trx() } }),
      T0,
    );
    await rejectPayment(db, (await paymentOf(db, orderNumber)).payment.id, "No such transaction");
    expect((await orderRow(db, orderNumber)).status).toBe("PAYMENT_REJECTED");
    await resubmitPayment(db, orderNumber, "01712345678", { senderNumber: "01811111111", trxId: "NEWTRX123" }, at(60));
    expect((await orderRow(db, orderNumber)).status).toBe("PENDING_VERIFICATION");
  });
});

describe("order status changes", () => {
  test("illegal jumps are refused and tracking codes are stored", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), T0);
    const o = await orderRow(db, orderNumber);
    await expect(setOrderStatus(db, o.id, "DELIVERED")).rejects.toThrow();
    await setOrderStatus(db, o.id, "SHIPPED", "Booked with Steadfast", "SF123456");
    const after = await orderRow(db, orderNumber);
    expect(after.status).toBe("SHIPPED");
    expect(after.courierTracking).toBe("SF123456");
  });

  test("owner cancelling a paid order returns stock and records the refund", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const n = await verifiedPreOrder(db, variant.id, 2, T0);
    await setOrderStatus(db, (await orderRow(db, n)).id, "CANCELLED", "Customer asked");
    const o = await orderRow(db, n);
    expect(o.refundDue).toBe(1360);
    expect((await getVariant(db, variant.id)).stock).toBe(10);
  });
});

describe("receiveBatch", () => {
  test("short arrival fills earliest pre-orders and refunds the rest", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    const a = await verifiedPreOrder(db, variant.id, 4, at(1));
    const b = await verifiedPreOrder(db, variant.id, 5, at(2));
    const c = await verifiedPreOrder(db, variant.id, 3, at(3));

    const sheet = await getBatchArrivalSheet(db, product.batchId!);
    expect(sheet.find((r) => r.variantId === variant.id)?.preordered).toBe(12);

    const report = await receiveBatch(db, product.batchId!, { [variant.id]: 10 });
    expect((await orderRow(db, a)).status).toBe("ARRIVED");
    expect((await orderRow(db, b)).status).toBe("ARRIVED");
    const cancelled = await orderRow(db, c);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.refundDue).toBe(2205); // ceil(3 × 2450 × 30%)
    expect(report.refunds).toEqual([
      { orderNumber: c, phone: "01712345678", amount: 2205, verified: true, items: ["AirStride Running Sneakers (Size 42) × 3"] },
    ]);
    expect(report.arrivedOrders.sort()).toEqual([a, b].sort());

    const v = await getVariant(db, variant.id);
    expect(v.stock).toBe(1);
    expect(v.preorderReserved).toBe(0);
    const [p] = await db.select().from(products).where(eq(products.id, product.id));
    expect(p.availability).toBe("IN_STOCK");
    expect(p.batchId).toBeNull();
    const [batch] = await db.select().from(batches).where(eq(batches.id, product.batchId!));
    expect(batch.status).toBe("ARRIVED");
  });

  test("a mixed order with an unfilled pre-order line keeps its in-stock items", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    const tee = (await variantOf(db, "oversized-cotton-tee", "M")).variant;
    await verifiedPreOrder(db, variant.id, 4, at(1));
    const mixed = await verifiedPreOrder(db, variant.id, 5, at(2), [{ variantId: tee.id, qty: 1 }]);
    const before = await orderRow(db, mixed);

    await receiveBatch(db, product.batchId!, { [variant.id]: 4 });
    const o = await orderRow(db, mixed);
    expect(o.status).toBe("ARRIVED");
    expect(o.total).toBe(before.total - 12250);
    expect(o.subtotal).toBe(before.subtotal - 12250);
    expect(o.refundDue).toBe(3675);
    expect(o.payOnDelivery).toBe(before.payOnDelivery - (12250 - 3675));
    const view = await trackOrder(db, mixed, "01712345678");
    expect(view?.items.find((i) => i.kind === "PRE_ORDER")?.cancelled).toBe(true);
  });
});

test("settings changes reach checkout", async () => {
  const db = await seededDb();
  const s = await getSettings(db);
  await updateSettings(db, { ...s, deliveryFees: { ...s.deliveryFees, CHANDPUR: 50 } });
  const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
  const { orderNumber } = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 1 }] }), T0);
  expect((await orderRow(db, orderNumber)).total).toBe(700);
});

test("upsertProduct creates and updates a product with variants", async () => {
  const db = await seededDb();
  const { product } = await variantOf(db, "oversized-cotton-tee");
  const id = await upsertProduct(db, {
    name: "Canvas Tote Bag", description: "Sturdy tote", categoryId: product.categoryId, images: [],
    price: 450, compareAtPrice: null, availability: "IN_STOCK", batchId: null, advancePercent: null,
    isActive: true, isFeatured: false, variants: [{ label: "Natural", stock: 5, priceOverride: null, preorderLimit: null }],
  });
  const [created] = await db.select().from(products).where(eq(products.id, id));
  expect(created.slug).toBe("canvas-tote-bag");
  await upsertProduct(db, {
    id, name: "Canvas Tote Bag", description: "Sturdy tote", categoryId: product.categoryId, images: [],
    price: 500, compareAtPrice: null, availability: "IN_STOCK", batchId: null, advancePercent: null,
    isActive: true, isFeatured: false, variants: [{ label: "Natural", stock: 7, priceOverride: null, preorderLimit: null }],
  });
  const [updated] = await db.select().from(products).where(eq(products.id, id));
  expect(updated.price).toBe(500);
});

test("dashboard counts pending payments and open batches", async () => {
  const db = await seededDb();
  const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
  await placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 1 }],
    payment: { senderNumber: "01811111111", trxId: trx() } }), new Date());
  const s = await dashboardStats(db);
  expect(s.pendingPayments).toBe(1);
  expect(s.openBatches).toBe(1);
  expect(s.ordersToday).toBe(1);
});

test("an unpaid pre-order filled at arrival puts its units on the shelf when it expires", async () => {
  const db = await seededDb();
  const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
  const { orderNumber } = await placeOrder(
    db,
    checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 2 }], payment: { senderNumber: "01811111111", trxId: trx() } }),
    T0,
  );
  await receiveBatch(db, product.batchId!, { [variant.id]: 5 }, at(10));
  expect((await getVariant(db, variant.id)).stock).toBe(3);
  const { expireStaleOrders } = await import("@/server/orders");
  expect(await expireStaleOrders(db, at(25 * 60))).toBe(1);
  expect((await orderRow(db, orderNumber)).status).toBe("EXPIRED");
  expect((await getVariant(db, variant.id)).stock).toBe(5);
});

describe("admin actions applied twice", () => {
  test("a payment verified twice is only counted once", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 1 }],
      payment: { senderNumber: "01811111111", trxId: trx() } }), T0);
    const { payment } = await paymentOf(db, orderNumber);
    const results = await Promise.allSettled([verifyPayment(db, payment.id), verifyPayment(db, payment.id)]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect((await orderRow(db, orderNumber)).amountPaid).toBe(payment.amount);
  });

  test("cancelling twice returns stock once", async () => {
    const db = await seededDb();
    const { variant } = await variantOf(db, "oversized-cotton-tee", "M");
    const { orderNumber } = await placeOrder(db, checkout({ lines: [{ variantId: variant.id, qty: 2 }] }), T0);
    const id = (await orderRow(db, orderNumber)).id;
    await Promise.allSettled([setOrderStatus(db, id, "CANCELLED"), setOrderStatus(db, id, "CANCELLED")]);
    expect((await getVariant(db, variant.id)).stock).toBe(10);
  });

  test("receiving a batch twice adds stock once", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    const results = await Promise.allSettled([
      receiveBatch(db, product.batchId!, { [variant.id]: 5 }), receiveBatch(db, product.batchId!, { [variant.id]: 5 }),
    ]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect((await getVariant(db, variant.id)).stock).toBe(5);
  });
});

describe("short arrival with an unverified advance", () => {
  test("no refund is owed for money not yet verified, and the amount to pay drops", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    await verifiedPreOrder(db, variant.id, 4, at(1));
    const { orderNumber } = await placeOrder(db, checkout({ method: "BKASH", lines: [{ variantId: variant.id, qty: 3 }],
      payment: { senderNumber: "01811111111", trxId: trx() } }), at(2));
    const report = await receiveBatch(db, product.batchId!, { [variant.id]: 4 }, at(10));
    const o = await orderRow(db, orderNumber);
    expect(o.status).toBe("CANCELLED");
    expect(o.refundDue).toBe(0);
    expect(o.payNow).toBe(0);
    expect(report.refunds).toEqual([
      { orderNumber, phone: "01712345678", amount: 2205, verified: false, items: ["AirStride Running Sneakers (Size 42) × 3"] },
    ]);
  });

  test("a payment verified after its line was dropped records the excess as a refund", async () => {
    const db = await seededDb();
    const { product, variant } = await variantOf(db, "airstride-running-sneakers", "Size 42");
    const tee = (await variantOf(db, "oversized-cotton-tee", "M")).variant;
    await verifiedPreOrder(db, variant.id, 4, at(1));
    const { orderNumber } = await placeOrder(db, checkout({ method: "BKASH",
      lines: [{ variantId: variant.id, qty: 3 }, { variantId: tee.id, qty: 1 }],
      payment: { senderNumber: "01811111111", trxId: trx() } }), at(2));
    const { payment } = await paymentOf(db, orderNumber);
    await receiveBatch(db, product.batchId!, { [variant.id]: 4 }, at(10));
    expect((await orderRow(db, orderNumber)).payNow).toBe(payment.amount - 2205);
    await verifyPayment(db, payment.id);
    const o = await orderRow(db, orderNumber);
    expect(o.amountPaid).toBe(payment.amount);
    expect(o.refundDue).toBe(2205);
  });
});
