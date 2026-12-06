import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, Executor } from "@/db/client";
import { batches, orderEvents, orderItems, orders, payments, products, variants } from "@/db/schema";
import { ORDER_STATUS_LABEL, initialStatus } from "@/lib/domain/orderStatus";
import { normalizeBdPhone } from "@/lib/domain/phone";
import { computeOrderPricing, MAX_QTY, PricingError, type PricingLine } from "@/lib/domain/pricing";
import type { DeliveryZone, LineKind, OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/domain/types";
import { notifyCustomer } from "./notify";
import { getSettings } from "./settings";

export const PAYMENT_WINDOW_MS = 24 * 3_600_000;

export interface CheckoutInput {
  checkoutId: string;
  name: string;
  phone: string;
  address: string;
  district: string;
  zone: DeliveryZone;
  method: PaymentMethod;
  lines: { variantId: string; qty: number }[];
  payment?: { senderNumber: string; trxId: string };
  /** What the customer was shown. If the server's price differs, the order is refused with PRICE_CHANGED. */
  expectedTotal?: number;
  expectedPayNow?: number;
}

export type CheckoutErrorCode =
  | "INVALID_INPUT" | "UNAVAILABLE" | "PREORDER_LIMIT" | "OUT_OF_STOCK"
  | "DUPLICATE_TRX" | "ADVANCE_REQUIRES_ONLINE_PAYMENT" | "EMPTY_CART" | "PRICE_CHANGED";

export class CheckoutError extends Error {
  constructor(
    public code: CheckoutErrorCode,
    message?: string,
    public details?: { variantId: string }[],
  ) {
    super(message ?? code);
    this.name = "CheckoutError";
  }
}

export interface OrderView {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  customerName: string;
  phone: string;
  address: string;
  district: string;
  zone: DeliveryZone;
  paymentMethod: PaymentMethod;
  subtotal: number;
  deliveryFee: number;
  total: number;
  payNow: number;
  payOnDelivery: number;
  amountPaid: number;
  refundDue: number;
  courierTracking: string | null;
  createdAt: Date;
  expiresAt: Date | null;
  canResubmit: boolean;
  items: {
    id: string; productName: string; variantLabel: string; unitPrice: number; qty: number;
    kind: LineKind; advanceAmount: number; cancelled: boolean; expectedArrival: string | null;
  }[];
  events: { status: OrderStatus; label: string; note: string | null; createdAt: Date }[];
  payments: { id: string; method: PaymentMethod; amount: number; senderNumber: string; trxId: string;
    status: PaymentStatus; rejectReason: string | null; createdAt: Date }[];
}

const phoneField = z.string().transform((v, ctx) => {
  const p = normalizeBdPhone(v);
  if (!p) {
    ctx.addIssue({ code: "custom", message: "Enter a valid Bangladeshi mobile number (01XXXXXXXXX)" });
    return z.NEVER;
  }
  return p;
});
const trxIdField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{6,20}$/, "Transaction ID must be 6–20 letters or numbers"));

const checkoutSchema = z
  .object({
    checkoutId: z.string().min(8).max(100),
    name: z.string().trim().min(2, "Enter your name").max(100),
    phone: phoneField,
    address: z.string().trim().min(5, "Enter your full address").max(300),
    district: z.string().trim().min(2, "Choose your district").max(50),
    zone: z.enum(["CHANDPUR", "INSIDE_DHAKA", "OUTSIDE_DHAKA"]),
    method: z.enum(["COD", "BKASH", "NAGAD"]),
    lines: z
      .array(z.object({ variantId: z.string().min(1), qty: z.number().int().min(1).max(MAX_QTY) }))
      .min(1, "Your cart is empty")
      .max(50),
    payment: z.object({ senderNumber: phoneField, trxId: trxIdField }).optional(),
    expectedTotal: z.number().int().min(0).optional(),
    expectedPayNow: z.number().int().min(0).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.method !== "COD" && !v.payment) {
      ctx.addIssue({ code: "custom", path: ["payment"], message: "Enter the number you paid from and the transaction ID" });
    }
  });

/** Finds the Postgres error (code/constraint) inside driver/ORM wrappers. */
function pgError(e: unknown): { code?: string; constraint?: string } {
  let cur = e as { code?: unknown; constraint?: string; cause?: unknown } | undefined;
  for (let i = 0; cur && i < 5; i++) {
    if (typeof cur.code === "string" && /^[0-9A-Z]{5}$/.test(cur.code)) {
      return { code: cur.code, constraint: cur.constraint };
    }
    cur = cur.cause as typeof cur;
  }
  return {};
}
const isUnique = (e: unknown, constraint: string) => {
  const p = pgError(e);
  return p.code === "23505" && (p.constraint ?? "").includes(constraint);
};

async function orderNumberByCheckout(db: Executor, checkoutId: string) {
  const [o] = await db.select({ orderNumber: orders.orderNumber }).from(orders).where(eq(orders.checkoutId, checkoutId));
  return o?.orderNumber ?? null;
}

export async function placeOrder(db: Db, raw: CheckoutInput, now = new Date()): Promise<{ orderNumber: string }> {
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CheckoutError("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Please check your details");
  }
  const input = parsed.data;

  const existing = await orderNumberByCheckout(db, input.checkoutId);
  if (existing) return { orderNumber: existing };

  await expireStaleOrders(db, now);

  // Merge repeated variants into one line.
  const qtyByVariant = new Map<string, number>();
  for (const l of input.lines) qtyByVariant.set(l.variantId, (qtyByVariant.get(l.variantId) ?? 0) + l.qty);
  if ([...qtyByVariant.values()].some((q) => q > MAX_QTY)) {
    throw new CheckoutError("INVALID_INPUT", `You can order at most ${MAX_QTY} of one item`);
  }
  const variantIds = [...qtyByVariant.keys()];

  let result: { orderNumber: string; orderId: string };
  try {
    result = await db.transaction(async (tx) => {
      const again = await orderNumberByCheckout(tx, input.checkoutId);
      if (again) return { orderNumber: again, orderId: "" };

      const settingsRow = await getSettings(tx);
      const rows = await tx
        .select({ v: variants, p: products })
        .from(variants)
        .innerJoin(products, eq(variants.productId, products.id))
        .where(inArray(variants.id, variantIds));
      const byId = new Map(rows.map((r) => [r.v.id, r]));

      const unavailable = variantIds.filter((id) => {
        const r = byId.get(id);
        return !r || !r.p.isActive || r.p.availability === "OUT_OF_STOCK";
      });
      if (unavailable.length) {
        throw new CheckoutError("UNAVAILABLE", "Some items are no longer available",
          unavailable.map((variantId) => ({ variantId })));
      }

      const lines = variantIds.map((id) => {
        const { v, p } = byId.get(id)!;
        const kind: LineKind = p.availability === "PRE_ORDER" ? "PRE_ORDER" : "IN_STOCK";
        return {
          v, p, kind,
          pricing: {
            unitPrice: v.priceOverride ?? p.price,
            qty: qtyByVariant.get(id)!,
            kind,
            advancePercent: p.advancePercent ?? settingsRow.defaultAdvancePercent,
          } satisfies PricingLine,
        };
      });

      const pricing = computeOrderPricing({
        lines: lines.map((l) => l.pricing),
        zone: input.zone,
        method: input.method,
        fees: settingsRow.deliveryFees,
      });
      if ((input.expectedTotal !== undefined && input.expectedTotal !== pricing.total)
        || (input.expectedPayNow !== undefined && input.expectedPayNow !== pricing.payNow)) {
        throw new CheckoutError("PRICE_CHANGED", "Prices changed since you opened checkout");
      }

      for (const l of lines) {
        const qty = l.pricing.qty;
        if (l.kind === "IN_STOCK") {
          const updated = await tx
            .update(variants)
            .set({ stock: sql`${variants.stock} - ${qty}` })
            .where(and(eq(variants.id, l.v.id), sql`${variants.stock} >= ${qty}`))
            .returning({ id: variants.id });
          if (!updated.length) {
            throw new CheckoutError("OUT_OF_STOCK", `Only ${l.v.stock} left of ${l.p.name} (${l.v.label})`,
              [{ variantId: l.v.id }]);
          }
        } else {
          const updated = await tx
            .update(variants)
            .set({ preorderReserved: sql`${variants.preorderReserved} + ${qty}` })
            .where(and(
              eq(variants.id, l.v.id),
              sql`(${variants.preorderLimit} IS NULL OR ${variants.preorderReserved} + ${qty} <= ${variants.preorderLimit})`,
            ))
            .returning({ id: variants.id });
          if (!updated.length) {
            throw new CheckoutError("PREORDER_LIMIT", `Pre-order slots for ${l.p.name} (${l.v.label}) are full`,
              [{ variantId: l.v.id }]);
          }
        }
      }

      const seqRes = await tx.execute(sql`select nextval('order_number_seq') as n`);
      const seqRows = (Array.isArray(seqRes) ? seqRes : (seqRes as { rows: { n: string | number }[] }).rows) as {
        n: string | number;
      }[];
      const orderNumber = `SUB-${Number(seqRows[0].n)}`;
      const status = initialStatus(input.method, pricing.hasPreOrder);

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          checkoutId: input.checkoutId,
          customerName: input.name,
          phone: input.phone,
          address: input.address,
          district: input.district,
          zone: input.zone,
          paymentMethod: input.method,
          status,
          subtotal: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          total: pricing.total,
          payNow: pricing.payNow,
          payOnDelivery: pricing.payOnDelivery,
          expiresAt: input.method === "COD" ? null : new Date(now.getTime() + PAYMENT_WINDOW_MS),
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: orders.id });

      await tx.insert(orderItems).values(
        lines.map((l, i) => ({
          orderId: order.id,
          productId: l.p.id,
          variantId: l.v.id,
          productName: l.p.name,
          variantLabel: l.v.label,
          unitPrice: l.pricing.unitPrice,
          qty: l.pricing.qty,
          kind: l.kind,
          advancePercent: l.pricing.advancePercent,
          advanceAmount: pricing.lineAdvances[i],
          batchId: l.kind === "PRE_ORDER" ? l.p.batchId : null,
        })),
      );
      await tx.insert(orderEvents).values({ orderId: order.id, status, note: "Order placed", createdAt: now });
      if (input.payment) {
        await tx.insert(payments).values({
          orderId: order.id,
          method: input.method,
          amount: pricing.payNow,
          senderNumber: input.payment.senderNumber,
          trxId: input.payment.trxId,
          createdAt: now,
        });
      }
      return { orderNumber, orderId: order.id };
    });
  } catch (e) {
    if (e instanceof PricingError) {
      throw new CheckoutError(e.code === "INVALID_QTY" ? "INVALID_INPUT" : e.code, e.code === "ADVANCE_REQUIRES_ONLINE_PAYMENT"
        ? "Pre-order items need an advance payment by bKash or Nagad" : undefined);
    }
    if (isUnique(e, "checkout_id")) {
      const n = await orderNumberByCheckout(db, input.checkoutId);
      if (n) return { orderNumber: n };
    }
    if (isUnique(e, "payments_method_trx")) {
      throw new CheckoutError("DUPLICATE_TRX", "This transaction ID has already been used");
    }
    throw e;
  }

  if (result.orderId) await notifyCustomer({ orderNumber: result.orderNumber, phone: input.phone }, "PLACED");
  return { orderNumber: result.orderNumber };
}

/** Puts an order's stock back: in-stock lines to shelf stock, pre-order lines out of the reservation. */
export async function releaseOrderStock(tx: Executor, orderId: string, onlyItemIds?: string[]): Promise<void> {
  const rows = await tx
    .select({ it: orderItems, batchStatus: batches.status })
    .from(orderItems)
    .leftJoin(batches, eq(orderItems.batchId, batches.id))
    .where(and(eq(orderItems.orderId, orderId), eq(orderItems.cancelled, false)));
  for (const { it, batchStatus } of rows) {
    if (onlyItemIds && !onlyItemIds.includes(it.id)) continue;
    // A pre-order line whose batch already arrived holds real units: they go back on the shelf.
    if (it.kind === "IN_STOCK" || batchStatus === "ARRIVED") {
      await tx.update(variants).set({ stock: sql`${variants.stock} + ${it.qty}` }).where(eq(variants.id, it.variantId));
    } else {
      await tx
        .update(variants)
        .set({ preorderReserved: sql`greatest(${variants.preorderReserved} - ${it.qty}, 0)` })
        .where(eq(variants.id, it.variantId));
    }
  }
}

async function loadOrderView(db: Executor, orderId: string, now: Date): Promise<OrderView | null> {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!o) return null;
  const [items, events, pays] = await Promise.all([
    db
      .select({ it: orderItems, expectedArrival: batches.expectedArrival, batchStatus: batches.status })
      .from(orderItems)
      .leftJoin(batches, eq(orderItems.batchId, batches.id))
      .where(eq(orderItems.orderId, o.id))
      .orderBy(asc(orderItems.productName)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, o.id)).orderBy(asc(orderEvents.createdAt)),
    db.select().from(payments).where(eq(payments.orderId, o.id)).orderBy(asc(payments.createdAt)),
  ]);
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    statusLabel: ORDER_STATUS_LABEL[o.status],
    customerName: o.customerName,
    phone: o.phone,
    address: o.address,
    district: o.district,
    zone: o.zone,
    paymentMethod: o.paymentMethod,
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    total: o.total,
    payNow: o.payNow,
    payOnDelivery: o.payOnDelivery,
    amountPaid: o.amountPaid,
    refundDue: o.refundDue,
    courierTracking: o.courierTracking,
    createdAt: o.createdAt,
    expiresAt: o.expiresAt,
    canResubmit: o.status === "PAYMENT_REJECTED" && !!o.expiresAt && o.expiresAt > now,
    items: items.map(({ it, expectedArrival, batchStatus }) => ({
      id: it.id,
      productName: it.productName,
      variantLabel: it.variantLabel,
      unitPrice: it.unitPrice,
      qty: it.qty,
      kind: it.kind,
      advanceAmount: it.advanceAmount,
      cancelled: it.cancelled,
      expectedArrival: it.kind === "PRE_ORDER" && batchStatus !== "ARRIVED" ? expectedArrival : null,
    })),
    events: events.map((e) => ({ status: e.status, label: ORDER_STATUS_LABEL[e.status], note: e.note, createdAt: e.createdAt })),
    payments: pays.map((p) => ({
      id: p.id, method: p.method, amount: p.amount, senderNumber: p.senderNumber, trxId: p.trxId,
      status: p.status, rejectReason: p.rejectReason, createdAt: p.createdAt,
    })),
  };
}

/** Order for the customer. Same null for an unknown order and a wrong phone. */
export async function trackOrder(db: Executor, orderNumber: string, phone: string, now = new Date()): Promise<OrderView | null> {
  const p = normalizeBdPhone(phone);
  if (!p) return null;
  const [o] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.orderNumber, orderNumber.trim().toUpperCase()), eq(orders.phone, p)));
  return o ? loadOrderView(db, o.id, now) : null;
}

/** Full order for the admin. */
export async function getOrderView(db: Executor, orderId: string, now = new Date()): Promise<OrderView | null> {
  return loadOrderView(db, orderId, now);
}

export async function resubmitPayment(
  db: Db,
  orderNumber: string,
  phone: string,
  p: { senderNumber: string; trxId: string },
  now = new Date(),
): Promise<void> {
  const view = await trackOrder(db, orderNumber, phone, now);
  if (!view) throw new CheckoutError("INVALID_INPUT", "Order not found");
  if (!view.canResubmit) throw new CheckoutError("INVALID_INPUT", "This order can no longer take a new payment");
  const parsed = z.object({ senderNumber: phoneField, trxId: trxIdField }).safeParse(p);
  if (!parsed.success) throw new CheckoutError("INVALID_INPUT", parsed.error.issues[0]?.message);
  try {
    await db.transaction(async (tx) => {
      await tx.insert(payments).values({
        orderId: view.id, method: view.paymentMethod, amount: view.payNow,
        senderNumber: parsed.data.senderNumber, trxId: parsed.data.trxId, createdAt: now,
      });
      await tx.update(orders).set({ status: "PENDING_VERIFICATION", updatedAt: now }).where(eq(orders.id, view.id));
      await tx.insert(orderEvents).values({
        orderId: view.id, status: "PENDING_VERIFICATION", note: "New payment submitted", createdAt: now,
      });
    });
  } catch (e) {
    if (isUnique(e, "payments_method_trx")) {
      throw new CheckoutError("DUPLICATE_TRX", "This transaction ID has already been used");
    }
    throw e;
  }
}

/** Expires online orders still unverified after the payment window. Returns how many. */
export async function expireStaleOrders(db: Db, now = new Date()): Promise<number> {
  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(inArray(orders.status, ["PENDING_VERIFICATION", "PAYMENT_REJECTED"]), lt(orders.expiresAt, now)));
  let n = 0;
  for (const { id } of stale) {
    const done = await db.transaction(async (tx) => {
      const claimed = await tx
        .update(orders)
        .set({ status: "EXPIRED", updatedAt: now })
        .where(and(eq(orders.id, id), inArray(orders.status, ["PENDING_VERIFICATION", "PAYMENT_REJECTED"])))
        .returning({ id: orders.id });
      if (!claimed.length) return false;
      await releaseOrderStock(tx, id);
      await tx.insert(orderEvents).values({
        orderId: id, status: "EXPIRED", note: "Payment not verified within 24 hours", createdAt: now,
      });
      return true;
    });
    if (done) n++;
  }
  return n;
}
