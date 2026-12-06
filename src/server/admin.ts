import { and, asc, count, desc, eq, gte, ilike, inArray, ne, notInArray, or, sql, sum, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db, Executor } from "@/db/client";
import { batches, categories, orderEvents, orderItems, orders, payments, products, variants } from "@/db/schema";
import { allocateArrival } from "@/lib/domain/allocation";
import { canTransition, ORDER_STATUS_LABEL, statusAfterVerification } from "@/lib/domain/orderStatus";
import type { Availability, BatchStatus, OrderStatus, PaymentMethod } from "@/lib/domain/types";
import { notifyCustomer, type NotifyEvent } from "./notify";
import { AdminError } from "./errors";
import { releaseOrderStock } from "./orders";

export { AdminError };

type Notice = { orderNumber: string; phone: string; event: NotifyEvent };
async function sendAll(notices: Notice[]) {
  for (const n of notices) await notifyCustomer(n, n.event);
}

async function hasUnarrivedPreOrder(tx: Executor, orderId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: orderItems.id })
    .from(orderItems)
    .leftJoin(batches, eq(orderItems.batchId, batches.id))
    .where(and(
      eq(orderItems.orderId, orderId),
      eq(orderItems.kind, "PRE_ORDER"),
      eq(orderItems.cancelled, false),
      or(sql`${batches.status} IS NULL`, ne(batches.status, "ARRIVED")),
    ))
    .limit(1);
  return rows.length > 0;
}

// ---------- Payments ----------

export async function verifyPayment(db: Db, paymentId: string, now = new Date()): Promise<void> {
  const notice = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!p) throw new AdminError("Payment not found");
    if (p.status !== "PENDING_VERIFICATION") throw new AdminError("This payment was already handled");
    const [o] = await tx.select().from(orders).where(eq(orders.id, p.orderId));
    if (o.status !== "PENDING_VERIFICATION") {
      throw new AdminError(`Order is "${ORDER_STATUS_LABEL[o.status]}" and can't take a payment now`);
    }
    const next = statusAfterVerification(await hasUnarrivedPreOrder(tx, o.id));
    // Conditional updates: a second click (or the expiry job) racing this one changes 0 rows and aborts.
    const claimed = await tx
      .update(payments)
      .set({ status: "VERIFIED", verifiedAt: now })
      .where(and(eq(payments.id, p.id), eq(payments.status, "PENDING_VERIFICATION")))
      .returning({ id: payments.id });
    if (!claimed.length) throw new AdminError("This payment was already handled");
    // Money beyond what is still owed now (e.g. a pre-order line was dropped at arrival) is owed back.
    const excess = Math.max(0, p.amount - Math.max(0, o.payNow - o.amountPaid));
    const moved = await tx
      .update(orders)
      .set({ status: next, amountPaid: sql`${orders.amountPaid} + ${p.amount}`,
        refundDue: sql`${orders.refundDue} + ${excess}`, expiresAt: null, updatedAt: now })
      .where(and(eq(orders.id, o.id), eq(orders.status, "PENDING_VERIFICATION")))
      .returning({ id: orders.id });
    if (!moved.length) throw new AdminError("This order changed meanwhile. Reload and try again.");
    await tx.insert(orderEvents).values({
      orderId: o.id, status: next, note: `Payment of ৳${p.amount} verified (${p.trxId})`, createdAt: now,
    });
    return { orderNumber: o.orderNumber, phone: o.phone, event: "PAYMENT_VERIFIED" as const };
  });
  await sendAll([notice]);
}

export async function rejectPayment(db: Db, paymentId: string, reason: string, now = new Date()): Promise<void> {
  const notice = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!p) throw new AdminError("Payment not found");
    if (p.status !== "PENDING_VERIFICATION") throw new AdminError("This payment was already handled");
    const [o] = await tx.select().from(orders).where(eq(orders.id, p.orderId));
    const claimed = await tx
      .update(payments)
      .set({ status: "REJECTED", rejectReason: reason || null })
      .where(and(eq(payments.id, p.id), eq(payments.status, "PENDING_VERIFICATION")))
      .returning({ id: payments.id });
    if (!claimed.length) throw new AdminError("This payment was already handled");
    if (o.status === "PENDING_VERIFICATION") {
      await tx
        .update(orders)
        .set({ status: "PAYMENT_REJECTED", updatedAt: now })
        .where(and(eq(orders.id, o.id), eq(orders.status, "PENDING_VERIFICATION")));
      await tx.insert(orderEvents).values({
        orderId: o.id, status: "PAYMENT_REJECTED", note: reason || "Payment could not be verified", createdAt: now,
      });
    }
    return { orderNumber: o.orderNumber, phone: o.phone, event: "PAYMENT_REJECTED" as const };
  });
  await sendAll([notice]);
}

export interface PendingPayment {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  method: PaymentMethod;
  amount: number;
  expected: number;
  senderNumber: string;
  trxId: string;
  createdAt: Date;
  expiresAt: Date | null;
}

export async function listPendingPayments(db: Executor): Promise<PendingPayment[]> {
  const rows = await db
    .select({ p: payments, o: orders })
    .from(payments)
    .innerJoin(orders, eq(payments.orderId, orders.id))
    .where(and(eq(payments.status, "PENDING_VERIFICATION"), eq(orders.status, "PENDING_VERIFICATION")))
    .orderBy(asc(payments.createdAt));
  return rows.map(({ p, o }) => ({
    paymentId: p.id, orderId: o.id, orderNumber: o.orderNumber, customerName: o.customerName, method: p.method,
    amount: p.amount, expected: o.payNow, senderNumber: p.senderNumber, trxId: p.trxId, createdAt: p.createdAt,
    expiresAt: o.expiresAt,
  }));
}

// ---------- Orders ----------

export async function setOrderStatus(
  db: Db, orderId: string, to: OrderStatus, note?: string, courierTracking?: string, now = new Date(),
): Promise<void> {
  const notice = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId));
    if (!o) throw new AdminError("Order not found");
    if (!canTransition(o.status, to)) {
      throw new AdminError(`Can't change "${ORDER_STATUS_LABEL[o.status]}" to "${ORDER_STATUS_LABEL[to]}"`);
    }
    const patch: Partial<typeof orders.$inferInsert> = { status: to, updatedAt: now, expiresAt: null };
    if (courierTracking?.trim()) patch.courierTracking = courierTracking.trim();
    if (to === "CANCELLED") patch.refundDue = o.amountPaid;
    // Only applies if nobody changed the status since we read it, so a double click can't apply twice.
    const moved = await tx
      .update(orders)
      .set(patch)
      .where(and(eq(orders.id, o.id), eq(orders.status, o.status)))
      .returning({ id: orders.id });
    if (!moved.length) throw new AdminError("This order changed meanwhile. Reload and try again.");
    if (to === "CANCELLED" && o.status !== "SHIPPED") await releaseOrderStock(tx, o.id);
    await tx.insert(orderEvents).values({ orderId: o.id, status: to, note: note?.trim() || null, createdAt: now });
    const event: NotifyEvent | null = to === "SHIPPED" ? "SHIPPED" : to === "CANCELLED" ? "CANCELLED" : to === "ARRIVED" ? "ARRIVED" : null;
    return event ? { orderNumber: o.orderNumber, phone: o.phone, event } : null;
  });
  if (notice) await sendAll([notice]);
}

export async function setCourierTracking(db: Db, orderId: string, code: string): Promise<void> {
  await db.update(orders).set({ courierTracking: code.trim() || null, updatedAt: new Date() }).where(eq(orders.id, orderId));
}

export interface OrderListRow {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  total: number;
  amountPaid: number;
  refundDue: number;
  createdAt: Date;
}

export async function listOrders(
  db: Executor, f: { status?: OrderStatus; q?: string; page?: number } = {},
): Promise<{ rows: OrderListRow[]; total: number }> {
  const conds: SQL[] = [];
  if (f.status) conds.push(eq(orders.status, f.status));
  if (f.q?.trim()) {
    const q = `%${f.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(orders.orderNumber, q), ilike(orders.phone, q), ilike(orders.customerName, q))!);
  }
  const where = conds.length ? and(...conds) : undefined;
  const page = Math.max(1, f.page ?? 1);
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName, phone: orders.phone,
        status: orders.status, paymentMethod: orders.paymentMethod, total: orders.total, amountPaid: orders.amountPaid,
        refundDue: orders.refundDue, createdAt: orders.createdAt,
      })
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(50)
      .offset((page - 1) * 50),
    db.select({ n: count() }).from(orders).where(where),
  ]);
  return { rows, total: n };
}

// ---------- Batches ----------

export interface ArrivalReport {
  /** verified=false: the advance was never confirmed received, so nothing is owed; check the payment first. */
  refunds: { orderNumber: string; phone: string; amount: number; verified: boolean; items: string[] }[];
  arrivedOrders: string[];
}

const OPEN_FOR_ALLOCATION: OrderStatus[] = ["WAITING_FOR_SHIPMENT", "PENDING_VERIFICATION", "PAYMENT_REJECTED"];

/**
 * Marks a batch arrived. Pre-orders are filled first come, first served; unfilled lines are
 * cancelled with their advance owed back; leftover units become shelf stock.
 */
export async function receiveBatch(
  db: Db, batchId: string, receivedInput: Record<string, number>, now = new Date(),
): Promise<ArrivalReport> {
  const { report, notices } = await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: batches.id }).from(batches).where(eq(batches.id, batchId));
    if (!existing) throw new AdminError("Batch not found");
    // Claim the batch first: a second submit changes 0 rows and stops here.
    const [batch] = await tx
      .update(batches)
      .set({ status: "ARRIVED", arrivedAt: now, updatedAt: now })
      .where(and(eq(batches.id, batchId), ne(batches.status, "ARRIVED")))
      .returning();
    if (!batch) throw new AdminError("This batch is already marked arrived");

    const batchProducts = await tx.select().from(products).where(eq(products.batchId, batchId));
    const productIds = batchProducts.map((p) => p.id);
    const batchVariants = productIds.length
      ? await tx.select().from(variants).where(inArray(variants.productId, productIds))
      : [];

    const received: Record<string, number> = {};
    for (const v of batchVariants) {
      const q = Math.floor(Number(receivedInput[v.id] ?? 0));
      if (!Number.isFinite(q) || q < 0) throw new AdminError("Received quantities must be 0 or more");
      received[v.id] = q;
    }

    const lineRows = await tx
      .select({ it: orderItems, o: orders })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(
        eq(orderItems.batchId, batchId),
        eq(orderItems.kind, "PRE_ORDER"),
        eq(orderItems.cancelled, false),
        inArray(orders.status, OPEN_FOR_ALLOCATION),
      ));

    const alloc = allocateArrival(
      received,
      lineRows.map(({ it, o }) => ({ lineId: it.id, orderId: o.id, variantId: it.variantId, qty: it.qty, orderedAt: o.createdAt })),
    );
    const unfilled = new Set(alloc.unfilled);

    const byOrder = new Map<string, { o: typeof orders.$inferSelect; lines: (typeof orderItems.$inferSelect)[] }>();
    for (const { it, o } of lineRows) {
      if (!byOrder.has(o.id)) byOrder.set(o.id, { o, lines: [] });
      byOrder.get(o.id)!.lines.push(it);
    }

    const report: ArrivalReport = { refunds: [], arrivedOrders: [] };
    const notices: Notice[] = [];

    for (const { o, lines } of byOrder.values()) {
      const dropped = lines.filter((l) => unfilled.has(l.id));
      if (dropped.length) {
        const lineTotal = dropped.reduce((s, l) => s + l.unitPrice * l.qty, 0);
        const advance = dropped.reduce((s, l) => s + l.advanceAmount, 0);
        await tx.update(orderItems).set({ cancelled: true }).where(inArray(orderItems.id, dropped.map((l) => l.id)));
        const remaining = await tx
          .select({ id: orderItems.id })
          .from(orderItems)
          .where(and(eq(orderItems.orderId, o.id), eq(orderItems.cancelled, false)));
        const items = dropped.map((l) => `${l.productName} (${l.variantLabel}) × ${l.qty}`);
        // Only money we verified is owed back; an unverified advance just stops being due.
        const verified = o.amountPaid > 0;
        const owed = verified ? advance : 0;
        const refundNote = verified ? `৳${advance} will be refunded.` : "No advance was received for it, so nothing is due.";
        if (remaining.length === 0) {
          await tx
            .update(orders)
            .set({ status: "CANCELLED", refundDue: sql`${orders.refundDue} + ${owed}`, subtotal: 0, total: 0,
              payNow: verified ? orders.payNow : 0, payOnDelivery: 0, expiresAt: null, updatedAt: now })
            .where(eq(orders.id, o.id));
          await tx.insert(orderEvents).values({
            orderId: o.id, status: "CANCELLED", createdAt: now,
            note: `Not enough units arrived in ${batch.code}. ${refundNote}`,
          });
          notices.push({ orderNumber: o.orderNumber, phone: o.phone, event: "CANCELLED" });
        } else {
          await tx
            .update(orders)
            .set({
              refundDue: sql`${orders.refundDue} + ${owed}`,
              payNow: verified ? orders.payNow : sql`greatest(${orders.payNow} - ${advance}, 0)`,
              subtotal: sql`${orders.subtotal} - ${lineTotal}`,
              total: sql`${orders.total} - ${lineTotal}`,
              payOnDelivery: sql`greatest(${orders.payOnDelivery} - ${lineTotal - advance}, 0)`,
              updatedAt: now,
            })
            .where(eq(orders.id, o.id));
          await tx.insert(orderEvents).values({
            orderId: o.id, status: o.status, createdAt: now,
            note: `Short shipment: ${items.join(", ")} cancelled. ${refundNote}`,
          });
        }
        if (advance > 0) {
          report.refunds.push({ orderNumber: o.orderNumber, phone: o.phone, amount: advance, verified, items });
          if (verified) notices.push({ orderNumber: o.orderNumber, phone: o.phone, event: "REFUND_DUE" });
        }
        if (remaining.length === 0) continue;
      }
    }

    for (const { o } of byOrder.values()) {
      const [fresh] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, o.id));
      if (fresh.status !== "WAITING_FOR_SHIPMENT") continue;
      if (await hasUnarrivedPreOrder(tx, o.id)) continue;
      await tx.update(orders).set({ status: "ARRIVED", updatedAt: now }).where(eq(orders.id, o.id));
      await tx.insert(orderEvents).values({
        orderId: o.id, status: "ARRIVED", note: `Batch ${batch.code} arrived in Bangladesh`, createdAt: now,
      });
      report.arrivedOrders.push(o.orderNumber);
      notices.push({ orderNumber: o.orderNumber, phone: o.phone, event: "ARRIVED" });
    }

    for (const v of batchVariants) {
      await tx
        .update(variants)
        .set({ stock: sql`${variants.stock} + ${alloc.leftover[v.id] ?? 0}`, preorderReserved: 0 })
        .where(eq(variants.id, v.id));
    }
    for (const p of batchProducts) {
      const left = batchVariants.filter((v) => v.productId === p.id).reduce((s, v) => s + (alloc.leftover[v.id] ?? 0), 0);
      await tx
        .update(products)
        .set({ availability: left > 0 ? "IN_STOCK" : "OUT_OF_STOCK", batchId: null, updatedAt: now })
        .where(eq(products.id, p.id));
    }

    return { report, notices };
  });
  await sendAll(notices);
  return report;
}

export interface ArrivalSheetRow {
  variantId: string;
  productId: string;
  productName: string;
  label: string;
  preordered: number;
}

export async function getBatchArrivalSheet(db: Executor, batchId: string): Promise<ArrivalSheetRow[]> {
  const vs = await db
    .select({ variantId: variants.id, productId: products.id, productName: products.name, label: variants.label })
    .from(variants)
    .innerJoin(products, eq(variants.productId, products.id))
    .where(eq(products.batchId, batchId))
    .orderBy(asc(products.name), asc(variants.sort));
  if (!vs.length) return [];
  const sums = await db
    .select({ variantId: orderItems.variantId, qty: sum(orderItems.qty) })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(and(
      eq(orderItems.batchId, batchId),
      eq(orderItems.cancelled, false),
      inArray(orders.status, OPEN_FOR_ALLOCATION),
    ))
    .groupBy(orderItems.variantId);
  const by = new Map(sums.map((s) => [s.variantId, Number(s.qty ?? 0)]));
  return vs.map((v) => ({ ...v, preordered: by.get(v.variantId) ?? 0 }));
}

export async function setBatchStatus(db: Db, batchId: string, to: "ORDERING" | "IN_TRANSIT"): Promise<void> {
  const [b] = await db.select().from(batches).where(eq(batches.id, batchId));
  if (!b) throw new AdminError("Batch not found");
  if (b.status === "ARRIVED") throw new AdminError("An arrived batch can't change status");
  await db.update(batches).set({ status: to, updatedAt: new Date() }).where(eq(batches.id, batchId));
}

export interface BatchRow {
  id: string;
  code: string;
  name: string;
  status: BatchStatus;
  expectedArrival: string;
  arrivedAt: Date | null;
  notes: string | null;
  productCount: number;
}

export async function listBatches(db: Executor): Promise<BatchRow[]> {
  const rows = await db
    .select({ b: batches, productCount: count(products.id) })
    .from(batches)
    .leftJoin(products, eq(products.batchId, batches.id))
    .groupBy(batches.id)
    .orderBy(desc(batches.expectedArrival));
  return rows.map(({ b, productCount }) => ({
    id: b.id, code: b.code, name: b.name, status: b.status, expectedArrival: b.expectedArrival,
    arrivedAt: b.arrivedAt, notes: b.notes, productCount,
  }));
}

export async function getBatch(db: Executor, id: string) {
  const [b] = await db.select().from(batches).where(eq(batches.id, id));
  return b ?? null;
}

const batchSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().min(2).max(30).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  expectedArrival: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick an expected arrival date"),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type BatchInput = z.input<typeof batchSchema>;

export async function upsertBatch(db: Db, input: BatchInput): Promise<string> {
  const d = parse(batchSchema, input);
  const values = { code: d.code, name: d.name, expectedArrival: d.expectedArrival, notes: d.notes || null, updatedAt: new Date() };
  try {
    if (d.id) {
      await db.update(batches).set(values).where(eq(batches.id, d.id));
      return d.id;
    }
    const [row] = await db.insert(batches).values(values).returning({ id: batches.id });
    return row.id;
  } catch (e) {
    if (String((e as { cause?: { code?: string } }).cause?.code ?? "") === "23505") {
      throw new AdminError(`Batch code ${d.code} is already used`);
    }
    throw e;
  }
}

// ---------- Catalog ----------

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new AdminError(r.error.issues[0]?.message ?? "Invalid input");
  return r.data;
}

export function slugify(s: string): string {
  return (
    s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80) ||
    "item"
  );
}

async function uniqueSlug(db: Executor, table: typeof products | typeof categories, base: string, exceptId?: string) {
  for (let i = 1; i < 100; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const [hit] = await db.select({ id: table.id }).from(table).where(eq(table.slug, candidate));
    if (!hit || hit.id === exceptId) return candidate;
  }
  return `${base}-${Date.now()}`;
}

const intOrNull = z.union([z.number().int().min(0), z.null()]).optional().transform((v) => v ?? null);

const productSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2, "Name is too short").max(150),
    slug: z.string().trim().max(90).optional(),
    description: z.string().max(5000).default(""),
    categoryId: z.string().min(1, "Choose a category"),
    images: z.array(z.string().trim().url().or(z.string().startsWith("/"))).max(10),
    price: z.number().int().min(1, "Price must be at least ৳1"),
    compareAtPrice: intOrNull,
    availability: z.enum(["IN_STOCK", "PRE_ORDER", "OUT_OF_STOCK"]),
    batchId: z.string().optional().nullable().transform((v) => v || null),
    advancePercent: z.union([z.number().int().min(1).max(100), z.null()]).optional().transform((v) => v ?? null),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    variants: z
      .array(z.object({
        id: z.string().optional(),
        label: z.string().trim().min(1, "Every variant needs a label").max(60),
        priceOverride: intOrNull,
        stock: z.number().int().min(0),
        preorderLimit: intOrNull,
      }))
      .min(1, "Add at least one variant (e.g. a size or \"Standard\")"),
  })
  .refine((p) => p.availability !== "PRE_ORDER" || p.batchId, {
    message: "Pre-order products need an import batch",
  });
export type ProductInput = z.input<typeof productSchema>;

export async function upsertProduct(db: Db, input: ProductInput): Promise<string> {
  const d = parse(productSchema, input);
  return db.transaction(async (tx) => {
    const slug = await uniqueSlug(tx, products, slugify(d.slug || d.name), d.id);
    const values = {
      name: d.name, slug, description: d.description, categoryId: d.categoryId, images: d.images, price: d.price,
      compareAtPrice: d.compareAtPrice, availability: d.availability as Availability,
      batchId: d.availability === "PRE_ORDER" ? d.batchId : null, advancePercent: d.advancePercent,
      isActive: d.isActive, isFeatured: d.isFeatured, updatedAt: new Date(),
    };
    let id = d.id;
    if (id) {
      await tx.update(products).set(values).where(eq(products.id, id));
    } else {
      [{ id }] = await tx.insert(products).values(values).returning({ id: products.id });
    }
    const keepIds = d.variants.filter((v) => v.id).map((v) => v.id!);
    // Remove variants no longer listed, unless an order references them.
    const removable = await tx
      .select({ id: variants.id })
      .from(variants)
      .where(and(
        eq(variants.productId, id!),
        keepIds.length ? notInArray(variants.id, keepIds) : undefined,
        sql`not exists (select 1 from ${orderItems} where ${orderItems.variantId} = ${variants.id})`,
      ));
    if (removable.length) await tx.delete(variants).where(inArray(variants.id, removable.map((r) => r.id)));
    for (const [i, v] of d.variants.entries()) {
      const vals = { label: v.label, priceOverride: v.priceOverride, stock: v.stock, preorderLimit: v.preorderLimit, sort: i };
      if (v.id) await tx.update(variants).set(vals).where(and(eq(variants.id, v.id), eq(variants.productId, id!)));
      else await tx.insert(variants).values({ ...vals, productId: id! });
    }
    return id!;
  });
}

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  categoryName: string;
  price: number;
  availability: Availability;
  batchCode: string | null;
  stock: number;
  reserved: number;
  isActive: boolean;
}

export async function listAdminProducts(db: Executor, q?: string): Promise<AdminProductRow[]> {
  const rows = await db
    .select({
      p: products, categoryName: categories.name, batchCode: batches.code,
      stock: sql<number>`coalesce((select sum(${variants.stock}) from ${variants} where ${variants.productId} = ${products.id}), 0)`,
      reserved: sql<number>`coalesce((select sum(${variants.preorderReserved}) from ${variants} where ${variants.productId} = ${products.id}), 0)`,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(batches, eq(products.batchId, batches.id))
    .where(q?.trim() ? ilike(products.name, `%${q.trim()}%`) : undefined)
    .orderBy(desc(products.updatedAt));
  return rows.map(({ p, categoryName, batchCode, stock, reserved }) => ({
    id: p.id, name: p.name, slug: p.slug, image: p.images[0] ?? null, categoryName, price: p.price,
    availability: p.availability, batchCode, stock: Number(stock), reserved: Number(reserved), isActive: p.isActive,
  }));
}

export async function getAdminProduct(db: Executor, id: string) {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  if (!p) return null;
  const vs = await db.select().from(variants).where(eq(variants.productId, id)).orderBy(asc(variants.sort));
  return { ...p, variants: vs };
}

const categorySchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(60),
  sort: z.number().int().default(0),
});
export type CategoryInput = z.input<typeof categorySchema>;

export async function upsertCategory(db: Db, input: CategoryInput): Promise<string> {
  const d = parse(categorySchema, input);
  const slug = await uniqueSlug(db, categories, slugify(d.name), d.id);
  if (d.id) {
    await db.update(categories).set({ name: d.name, slug, sort: d.sort, updatedAt: new Date() }).where(eq(categories.id, d.id));
    return d.id;
  }
  const [row] = await db.insert(categories).values({ name: d.name, slug, sort: d.sort }).returning({ id: categories.id });
  return row.id;
}

// ---------- Dashboard ----------

const DHAKA_OFFSET_MS = 6 * 3_600_000;

export async function dashboardStats(db: Executor, now = new Date()) {
  const local = new Date(now.getTime() + DHAKA_OFFSET_MS);
  const dayStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - DHAKA_OFFSET_MS);
  const monthStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - DHAKA_OFFSET_MS);
  const live = notInArray(orders.status, ["CANCELLED", "EXPIRED"]);
  const [[pp], [ot], [rev], [ob]] = await Promise.all([
    db.select({ n: count() }).from(payments).innerJoin(orders, eq(payments.orderId, orders.id))
      .where(and(eq(payments.status, "PENDING_VERIFICATION"), eq(orders.status, "PENDING_VERIFICATION"))),
    db.select({ n: count() }).from(orders).where(gte(orders.createdAt, dayStart)),
    db.select({ s: sum(orders.total) }).from(orders).where(and(gte(orders.createdAt, monthStart), live)),
    db.select({ n: count() }).from(batches).where(ne(batches.status, "ARRIVED")),
  ]);
  return { pendingPayments: pp.n, ordersToday: ot.n, revenueThisMonth: Number(rev.s ?? 0), openBatches: ob.n };
}
