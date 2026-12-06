import { sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, jsonb, pgSequence, pgTable, text, timestamp, unique,
} from "drizzle-orm/pg-core";
import type {
  Availability, BatchStatus, DeliveryZone, LineKind, OrderStatus, PaymentMethod, PaymentStatus,
} from "@/lib/domain/types";

const id = () => text("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const orderNumberSeq = pgSequence("order_number_seq", { startWith: 10001 });

export const categories = pgTable("categories", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  parentId: text("parent_id"),
  sort: integer("sort").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const batches = pgTable("batches", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  status: text("status").$type<BatchStatus>().notNull().default("ORDERING"),
  expectedArrival: date("expected_arrival", { mode: "string" }).notNull(),
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable(
  "products",
  {
    id: id(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull().default(""),
    categoryId: text("category_id").notNull().references(() => categories.id),
    images: text("images").array().notNull().default(sql`'{}'::text[]`),
    price: integer("price").notNull(),
    compareAtPrice: integer("compare_at_price"),
    availability: text("availability").$type<Availability>().notNull(),
    batchId: text("batch_id").references(() => batches.id),
    advancePercent: integer("advance_percent"),
    isActive: boolean("is_active").notNull().default(true),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_batch_idx").on(t.batchId),
    check("advance_percent_range", sql`${t.advancePercent} IS NULL OR (${t.advancePercent} BETWEEN 1 AND 100)`),
  ],
);

export const variants = pgTable(
  "variants",
  {
    id: id(),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    priceOverride: integer("price_override"),
    stock: integer("stock").notNull().default(0),
    preorderLimit: integer("preorder_limit"),
    preorderReserved: integer("preorder_reserved").notNull().default(0),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    check("stock_non_negative", sql`${t.stock} >= 0`),
    check("reserved_non_negative", sql`${t.preorderReserved} >= 0`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    orderNumber: text("order_number").notNull().unique(),
    checkoutId: text("checkout_id").notNull().unique(),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    address: text("address").notNull(),
    district: text("district").notNull(),
    zone: text("zone").$type<DeliveryZone>().notNull(),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull(),
    status: text("status").$type<OrderStatus>().notNull(),
    subtotal: integer("subtotal").notNull(),
    deliveryFee: integer("delivery_fee").notNull(),
    total: integer("total").notNull(),
    payNow: integer("pay_now").notNull(),
    payOnDelivery: integer("pay_on_delivery").notNull(),
    amountPaid: integer("amount_paid").notNull().default(0),
    refundDue: integer("refund_due").notNull().default(0),
    courierTracking: text("courier_tracking"),
    notes: text("notes"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("orders_status_idx").on(t.status), index("orders_phone_idx").on(t.phone)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id),
    variantId: text("variant_id").notNull().references(() => variants.id),
    productName: text("product_name").notNull(),
    variantLabel: text("variant_label").notNull(),
    unitPrice: integer("unit_price").notNull(),
    qty: integer("qty").notNull(),
    kind: text("kind").$type<LineKind>().notNull(),
    advancePercent: integer("advance_percent").notNull(),
    advanceAmount: integer("advance_amount").notNull(),
    batchId: text("batch_id").references(() => batches.id),
    cancelled: boolean("cancelled").notNull().default(false),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_variant_idx").on(t.variantId)],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").$type<OrderStatus>().notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    method: text("method").$type<PaymentMethod>().notNull(),
    amount: integer("amount").notNull(),
    senderNumber: text("sender_number").notNull(),
    trxId: text("trx_id").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("PENDING_VERIFICATION"),
    rejectReason: text("reject_reason"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique("payments_method_trx_unique").on(t.method, t.trxId), index("payments_order_idx").on(t.orderId)],
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  data: jsonb("data").notNull(),
  updatedAt: updatedAt(),
});
