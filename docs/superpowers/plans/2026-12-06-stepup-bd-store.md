# StepUp BD Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build StepUp BD's online store: a storefront that sells in-stock items and pre-order items (with partial advance), plus an owner-only admin for products, import batches, orders and payment verification.

**Architecture:** One Next.js App Router app. All money/status/allocation rules live in pure TypeScript modules under `src/lib/domain/` (unit tested, no I/O). Server modules under `src/server/` wrap those rules with database access through Drizzle ORM; pages and server actions call only `src/server/`. Database is PGlite (embedded Postgres) for local dev and tests, Neon Postgres in production. Same schema and migrations for both.

**Tech Stack:** Next.js 16 (App Router, TypeScript, server actions), React 19, Tailwind CSS 4, Drizzle ORM + drizzle-kit, `@electric-sql/pglite` (dev/test), `@neondatabase/serverless` (prod), `jose` + WebCrypto PBKDF2 (admin session), `zod` (input validation), Vitest, `@opennextjs/cloudflare` (deploy target).

**Spec:** `docs/superpowers/specs/2026-12-06-stepup-bd-design.md`

**Deviation from spec (Claude's call, technical only):** the spec names Prisma; this plan uses **Drizzle** because it runs on Cloudflare Workers with no extra engine and supports PGlite, so the owner can develop locally with no database account.

## Global Constraints

- Currency BDT only; amounts are **whole-taka integers**; display as `৳1,250` (`formatTaka`).
- BD mobile numbers: 11 digits matching `^01[3-9]\d{8}$` after normalising; accept `+880`/`880` prefix, spaces and dashes.
- Brand: background `#090a0f`, amber accent `#f59e0b` (hover `#fbbf24`, dark `#d97706`), body font Inter, headings Plus Jakarta Sans. Dark theme only.
- Store name text logo "StepUp BD"; support phone `+880 1629750039`; location Chandpur, Bangladesh.
- Default pre-order advance **30%**, per-product override `advancePercent` (integer 1–100).
- Delivery zones and default fees: `CHANDPUR` ৳60, `INSIDE_DHAKA` ৳80, `OUTSIDE_DHAKA` ৳130 (editable in admin settings).
- Unverified online payments expire after **24 hours**.
- Prices are always read from the database at checkout. Client-sent prices are ignored.
- Every `/admin` page and every admin server action must check the session server-side (`requireAdmin()`), not only the proxy.
- Mobile first: every page usable at 360px wide.
- English UI copy; keep user-facing strings in components (no i18n framework in v1).

## Review Focus

1. **Two customers grab the last pre-order slots at once.** The pre-order limit must never be exceeded. Reservation is a single conditional `UPDATE … WHERE preorder_reserved + qty <= preorder_limit`. Test in Task 7.
2. **The cart is stale.** A price changed or an item sold out after it was added. Checkout uses server prices and rejects unavailable lines with a clear message. Test in Task 7.
3. **Phone typed many ways** (`+880 1712-345678`, `8801712345678`) normalises to `01712345678`. Short or invalid numbers are rejected. Test in Task 2.
4. **Double-clicking "Place order"** creates exactly one order (idempotency key `checkoutId`). Test in Task 7.
5. **The same bKash/Nagad transaction ID is reused** for a second order. It is rejected. Test in Task 7.

---

## File Structure

```
src/
  lib/domain/money.ts          formatTaka, ceilPercent
  lib/domain/phone.ts          normalizeBdPhone
  lib/domain/types.ts          shared enums/types
  lib/domain/pricing.ts        computeOrderPricing
  lib/domain/orderStatus.ts    canTransition, statusAfterVerification, label maps
  lib/domain/allocation.ts     allocateArrival
  db/schema.ts                 Drizzle tables
  db/client.ts                 getDb(), createTestDb()
  db/seed.ts                   sample categories/products/batch/settings
  server/settings.ts           getSettings, updateSettings
  server/catalog.ts            listProducts, getProductBySlug, listCategories, getActiveBatch
  server/orders.ts             placeOrder, trackOrder, resubmitPayment, expireStaleOrders
  server/admin.ts              payment verification, order status, batch arrival, CRUD
  server/auth.ts               login, logout, requireAdmin, session sign/verify
  server/notify.ts             notifyCustomer (console implementation)
  app/(store)/...              storefront pages
  app/admin/...                admin pages
  app/api/cron/expire/route.ts expiry endpoint
  components/...               UI pieces
  proxy.ts                     redirects unauthenticated /admin requests
tests/                         Vitest tests mirroring src/
```

---

### Task 1: Project scaffold and brand theme

**Files:**
- Create: Next.js app in `D:\Web Development\Projects\stepup-bd` (keep existing `docs/`), `vitest.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `tests/smoke.test.ts`, `.env.example`, `.gitignore` (include `.data/`, `.env*.local`)

**Interfaces:**
- Produces: `npm run dev`, `npm test` (vitest run), `npm run build`, `npm run lint`; Tailwind theme tokens `--color-brand-400/500/600`, `--color-ink` (`#090a0f`), fonts `font-sans` (Inter), `font-display` (Plus Jakarta Sans) via `next/font/google`.

- [ ] **Step 1:** Scaffold with `npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --no-turbopack` (the folder already holds `docs/`, so move it aside and restore it if the tool refuses a non-empty folder). Add vitest and `@vitejs/plugin-react`, `vite-tsconfig-paths`.
- [ ] **Step 2:** Write `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test`. Expected: 1 passed.
- [ ] **Step 3:** Set brand tokens in `globals.css` (`@theme`), body `bg-[#090a0f] text-gray-100`, and fonts in `layout.tsx`. Metadata title `StepUp BD — Imported shoes, clothes & gadgets`.
- [ ] **Step 4:** Run `npm run build`. Expected: build succeeds.
- [ ] **Step 5:** Commit `chore: scaffold Next.js app with brand theme`.

---

### Task 2: Money, phone and shared types

**Files:**
- Create: `src/lib/domain/types.ts`, `src/lib/domain/money.ts`, `src/lib/domain/phone.ts`
- Test: `tests/domain/money.test.ts`, `tests/domain/phone.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Availability = 'IN_STOCK' | 'PRE_ORDER' | 'OUT_OF_STOCK';
  export type DeliveryZone = 'CHANDPUR' | 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA';
  export type PaymentMethod = 'COD' | 'BKASH' | 'NAGAD';
  export type LineKind = 'IN_STOCK' | 'PRE_ORDER';
  export type OrderStatus = 'PENDING_VERIFICATION' | 'PAYMENT_REJECTED' | 'CONFIRMED'
    | 'WAITING_FOR_SHIPMENT' | 'ARRIVED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'EXPIRED';
  export type BatchStatus = 'ORDERING' | 'IN_TRANSIT' | 'ARRIVED';
  export type PaymentStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
  export function formatTaka(amount: number): string;            // money.ts
  export function ceilPercent(amount: number, percent: number): number; // money.ts
  export function normalizeBdPhone(input: string): string | null; // phone.ts
  ```

- [ ] **Step 1: Write failing tests**
  ```ts
  expect(formatTaka(1250)).toBe('৳1,250');
  expect(formatTaka(18999)).toBe('৳18,999');
  expect(formatTaka(0)).toBe('৳0');
  expect(ceilPercent(999, 30)).toBe(300);      // 299.7 → 300
  expect(ceilPercent(18999, 50)).toBe(9500);   // 9499.5 → 9500
  expect(ceilPercent(2450, 30)).toBe(735);
  expect(normalizeBdPhone('01712345678')).toBe('01712345678');
  expect(normalizeBdPhone('+880 1712-345678')).toBe('01712345678');
  expect(normalizeBdPhone('8801712345678')).toBe('01712345678');
  expect(normalizeBdPhone('0171234567')).toBeNull();   // 10 digits
  expect(normalizeBdPhone('01212345678')).toBeNull();  // invalid operator digit
  expect(normalizeBdPhone('abc')).toBeNull();
  ```
- [ ] **Step 2:** Run `npx vitest run tests/domain`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement. `formatTaka` uses `Intl.NumberFormat('en-US')` with a `৳` prefix. `ceilPercent` must use integer math, `Math.ceil(amount * percent / 100)` after multiplying first, to avoid float drift.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: money and phone helpers`.

---

### Task 3: Pricing module

**Files:**
- Create: `src/lib/domain/pricing.ts`
- Test: `tests/domain/pricing.test.ts`

**Interfaces:**
- Consumes: types, `ceilPercent`.
- Produces:
  ```ts
  export interface PricingLine { unitPrice: number; qty: number; kind: LineKind; advancePercent: number }
  export interface PricingInput { lines: PricingLine[]; zone: DeliveryZone; method: PaymentMethod;
    fees: Record<DeliveryZone, number> }
  export interface PricingResult { subtotal: number; deliveryFee: number; total: number;
    lineAdvances: number[]; payNow: number; payOnDelivery: number; hasPreOrder: boolean }
  export class PricingError extends Error { code: 'EMPTY_CART' | 'ADVANCE_REQUIRES_ONLINE_PAYMENT' | 'INVALID_QTY' }
  export function computeOrderPricing(input: PricingInput): PricingResult;
  ```
- Rules (from spec 10a): no pre-order lines + COD → payNow 0; no pre-order lines + BKASH/NAGAD → payNow = subtotal + fee; any pre-order line → method must be BKASH/NAGAD, payNow = Σ ceilPercent(lineTotal, advancePercent) over pre-order lines only, everything else on delivery. `lineAdvances[i]` is 0 for in-stock lines. qty must be an integer from 1 to 20.

- [ ] **Step 1: Write failing tests** (fees `{CHANDPUR:60, INSIDE_DHAKA:80, OUTSIDE_DHAKA:130}`)
  - `in-stock COD`: 650×2 IN_STOCK, CHANDPUR, COD → `{subtotal:1300, deliveryFee:60, total:1360, payNow:0, payOnDelivery:1360, hasPreOrder:false}`
  - `in-stock online`: same with BKASH → `payNow:1360, payOnDelivery:0`
  - `mixed cart`: 2450×1 PRE_ORDER 30%, 18999×1 PRE_ORDER 50%, 650×2 IN_STOCK; OUTSIDE_DHAKA; NAGAD → `subtotal:22749, deliveryFee:130, total:22879, lineAdvances:[735,9500,0], payNow:10235, payOnDelivery:12644`
  - `rounds advance up per line`: 999×1 PRE_ORDER 30% + 999×1 PRE_ORDER 30% → `payNow:600` (not 599)
  - `pre-order with COD throws ADVANCE_REQUIRES_ONLINE_PAYMENT`
  - `empty cart throws EMPTY_CART`; `qty 0 or 21 throws INVALID_QTY`
- [ ] **Step 2:** Run `npx vitest run tests/domain/pricing.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `computeOrderPricing` in `src/lib/domain/pricing.ts`.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: order pricing with pre-order advance`.

---

### Task 4: Order status rules

**Files:**
- Create: `src/lib/domain/orderStatus.ts`
- Test: `tests/domain/orderStatus.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function canTransition(from: OrderStatus, to: OrderStatus): boolean;
  export function initialStatus(method: PaymentMethod, hasPreOrder: boolean): OrderStatus;
  export function statusAfterVerification(hasUnarrivedPreOrder: boolean): OrderStatus;
  export const ORDER_STATUS_LABEL: Record<OrderStatus, string>;
  export const TERMINAL_STATUSES: OrderStatus[]; // DELIVERED, CANCELLED, EXPIRED
  ```
- Allowed transitions (exact table):
  - PENDING_VERIFICATION → CONFIRMED, WAITING_FOR_SHIPMENT, PAYMENT_REJECTED, EXPIRED, CANCELLED
  - PAYMENT_REJECTED → PENDING_VERIFICATION, EXPIRED, CANCELLED
  - CONFIRMED → SHIPPED, CANCELLED
  - WAITING_FOR_SHIPMENT → ARRIVED, CANCELLED
  - ARRIVED → SHIPPED, CANCELLED
  - SHIPPED → DELIVERED, CANCELLED
  - DELIVERED, CANCELLED, EXPIRED → none
- Labels: "Awaiting payment check", "Payment rejected – resubmit", "Confirmed", "Waiting for China shipment", "Arrived in Bangladesh", "Shipped", "Delivered", "Cancelled", "Expired (unpaid)".

- [ ] **Step 1: Write failing tests:** each allowed pair is true; `CONFIRMED→DELIVERED` false; `DELIVERED→CANCELLED` false; `initialStatus('COD', false)` = `CONFIRMED`; `initialStatus('BKASH', false)` = `PENDING_VERIFICATION`; `initialStatus('NAGAD', true)` = `PENDING_VERIFICATION`; `statusAfterVerification(true)` = `WAITING_FOR_SHIPMENT`; `statusAfterVerification(false)` = `CONFIRMED`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement as a `Record<OrderStatus, OrderStatus[]>` table.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: order status rules`.

---

### Task 5: Batch arrival allocation (first come, first served)

**Files:**
- Create: `src/lib/domain/allocation.ts`
- Test: `tests/domain/allocation.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface PreOrderLine { lineId: string; orderId: string; variantId: string; qty: number; orderedAt: Date }
  export interface AllocationResult { filled: string[]; unfilled: string[]; leftover: Record<string, number> }
  export function allocateArrival(received: Record<string, number>, lines: PreOrderLine[]): AllocationResult;
  ```
- Algorithm: per variant, sort lines by `orderedAt` ascending (tie → `lineId`). Walk in order. Fill a line only if the remaining quantity ≥ its full qty (no partial lines), otherwise mark it unfilled and keep walking. Leftover = what remains per variant (a variant missing from `received` counts as 0).

- [ ] **Step 1: Write failing tests**
  - received `{v1:10}`, lines A(v1,4,t1), B(v1,5,t2), C(v1,3,t3) → filled `[A,B]`, unfilled `[C]`, leftover `{v1:1}`
  - received `{v1:10}`, A(v1,8,t1), B(v1,5,t2), C(v1,2,t3) → filled `[A,C]`, unfilled `[B]`, leftover `{v1:0}`
  - received `{v1:20}`, no lines → leftover `{v1:20}`
  - line for v2 with received `{v1:5}` → v2 line unfilled
  - input order shuffled → same result (sorted by time)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: first-come-first-served arrival allocation`.

---

### Task 6: Database schema, client and seed

**Files:**
- Create: `src/db/schema.ts`, `src/db/client.ts`, `src/db/seed.ts`, `drizzle.config.ts`, `drizzle/` (generated migrations), `public/placeholders/{shoes,clothes,gadgets,phones,computer-parts}.svg`
- Test: `tests/db/seed.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Db = /* Drizzle PgDatabase type shared by PGlite and Neon drivers */;
  export function getDb(): Db;                   // DATABASE_URL unset or "pglite:<dir>" → PGlite at ./.data/pglite; else Neon (Pool from @neondatabase/serverless, created per request)
  export async function createTestDb(): Promise<Db>; // in-memory PGlite with migrations applied
  export async function seed(db: Db): Promise<void>; // idempotent
  ```
- Tables (snake_case columns, `id` = text uuid default `gen_random_uuid()`, `created_at`/`updated_at` timestamps):
  - `categories`: name, slug (unique), parent_id nullable, sort int
  - `batches`: code (unique), name, status BatchStatus default ORDERING, expected_arrival date, arrived_at nullable, notes
  - `products`: name, slug (unique), description, category_id, images text[] , price int, compare_at_price int nullable, availability Availability, batch_id nullable, advance_percent int nullable, is_active bool default true, is_featured bool default false
  - `variants`: product_id, label, price_override int nullable, stock int default 0 (CHECK ≥ 0), preorder_limit int nullable, preorder_reserved int default 0 (CHECK ≥ 0), sort int
  - `orders`: order_number text unique (`SUB-` + sequence starting 10001), checkout_id text unique, customer_name, phone, address, district, zone, payment_method, status, subtotal, delivery_fee, total, pay_now, pay_on_delivery, amount_paid default 0, refund_due default 0, courier_tracking nullable, notes nullable, expires_at nullable
  - `order_items`: order_id, product_id, variant_id, product_name, variant_label, unit_price, qty, kind LineKind, advance_percent, advance_amount, batch_id nullable, cancelled bool default false
  - `order_events`: order_id, status, note, created_at
  - `payments`: order_id, method, amount, sender_number, trx_id, status PaymentStatus, verified_at nullable; UNIQUE(method, trx_id)
  - `settings`: single row id=1, json `data` (shape `StoreSettings` from Task 8)
- Seed: categories Shoes, Clothes, Gadgets, Smartphones, Computer Parts. Batch `CN-JAN27` "January Air Cargo", status ORDERING, expected arrival = today + 21 days. 12 products: at least 2 per category, 5 of them PRE_ORDER on CN-JAN27 (one with `advance_percent` 50 and `preorder_limit` 20), sizes 39–44 for shoes, S–XL for clothes, colour/storage for phones. Default settings row.

- [ ] **Step 1: Write failing test:** `createTestDb()` then `seed(db)` twice → 5 categories, 12 products, 1 batch, settings row exists (seed is idempotent).
- [ ] **Step 2:** Run `npx vitest run tests/db`. Expected: FAIL.
- [ ] **Step 3:** Write schema, run `npx drizzle-kit generate`, implement client and seed. Add npm scripts `db:generate`, `db:migrate`, `db:seed`.
- [ ] **Step 4:** Run the test. Expected: PASS. Run `npm run db:migrate && npm run db:seed`. Expected: no errors; `.data/pglite` exists.
- [ ] **Step 5:** Commit `feat: database schema and seed data`.

---

### Task 7: Catalog queries and order placement

**Files:**
- Create: `src/server/catalog.ts`, `src/server/orders.ts`, `src/server/notify.ts`, `src/server/settings.ts` (getter only here)
- Test: `tests/server/catalog.test.ts`, `tests/server/orders.test.ts`

**Interfaces:**
- Consumes: `Db`, pricing, orderStatus, phone.
- Produces:
  ```ts
  // catalog.ts
  export interface ProductFilter { category?: string; availability?: Availability; q?: string;
    minPrice?: number; maxPrice?: number; sort?: 'newest' | 'price_asc' | 'price_desc'; page?: number }
  export function listProducts(db: Db, f: ProductFilter): Promise<{ items: ProductCard[]; total: number }>; // 24 per page, active only
  export function getProductBySlug(db: Db, slug: string): Promise<ProductDetail | null>; // includes variants, batch, effectiveAdvancePercent, preorderRemaining per variant
  export function listCategories(db: Db): Promise<Category[]>;
  export function getActiveBatch(db: Db): Promise<Batch | null>; // soonest non-ARRIVED batch
  // orders.ts
  export interface CheckoutInput { checkoutId: string; name: string; phone: string; address: string; district: string;
    zone: DeliveryZone; method: PaymentMethod; lines: { variantId: string; qty: number }[];
    payment?: { senderNumber: string; trxId: string } }
  export class CheckoutError extends Error { code: 'INVALID_INPUT' | 'UNAVAILABLE' | 'PREORDER_LIMIT' | 'OUT_OF_STOCK'
    | 'DUPLICATE_TRX' | 'ADVANCE_REQUIRES_ONLINE_PAYMENT' | 'EMPTY_CART'; details?: { variantId: string }[] }
  export function placeOrder(db: Db, input: CheckoutInput, now?: Date): Promise<{ orderNumber: string }>;
  export function trackOrder(db: Db, orderNumber: string, phone: string): Promise<OrderView | null>;
  export function resubmitPayment(db: Db, orderNumber: string, phone: string, p: { senderNumber: string; trxId: string }): Promise<void>;
  export function expireStaleOrders(db: Db, now?: Date): Promise<number>; // returns count expired
  // notify.ts
  export type NotifyEvent = 'PLACED' | 'PAYMENT_VERIFIED' | 'PAYMENT_REJECTED' | 'ARRIVED' | 'SHIPPED' | 'CANCELLED' | 'REFUND_DUE';
  export async function notifyCustomer(order: { orderNumber: string; phone: string }, event: NotifyEvent): Promise<void>; // console.log in v1
  ```
- `placeOrder` in a single transaction: validate with zod and `normalizeBdPhone`; same `checkoutId` already exists → return that order's number; load variants/products from the DB (ignore client prices); a line is PRE_ORDER if the product's availability is PRE_ORDER, IN_STOCK if IN_STOCK; OUT_OF_STOCK or inactive → `UNAVAILABLE`; in-stock: `UPDATE variants SET stock = stock - qty WHERE id=? AND stock >= qty` (0 rows → `OUT_OF_STOCK`); pre-order: `UPDATE … SET preorder_reserved = preorder_reserved + qty WHERE id=? AND (preorder_limit IS NULL OR preorder_reserved + qty <= preorder_limit)` (0 rows → `PREORDER_LIMIT`); compute pricing; online payment requires `payment` with a trxId of 6–20 alphanumerics; insert the payment (unique violation → `DUPLICATE_TRX`); `expires_at = now + 24h` for online orders; insert an `order_events` row; call `notifyCustomer(…, 'PLACED')`.
- `trackOrder`: returns null unless the phone (normalised) matches the order. The same null comes back for a wrong phone and an unknown order.
- `expireStaleOrders`: orders in PENDING_VERIFICATION/PAYMENT_REJECTED with `expires_at < now` → EXPIRED, release stock (in-stock lines add back to `stock`; pre-order lines subtract from `preorder_reserved`), add an event.
- `resubmitPayment`: only from PAYMENT_REJECTED and before `expires_at`; inserts a new payment and moves the order to PENDING_VERIFICATION.

- [ ] **Step 1: Write failing tests** (fresh `createTestDb()` + `seed` per test)
  - `listProducts({availability:'PRE_ORDER'})` returns exactly the 5 pre-order seeds; `q:'sneaker'` is case-insensitive on name.
  - `getProductBySlug` for the 50% product → `effectiveAdvancePercent` 50; for others 30.
  - COD in-stock order → status CONFIRMED, variant stock reduced by qty, `pay_now` 0.
  - **Stale price:** client cannot send a price. After the order, change the product price in the DB → the stored order `unit_price` keeps the old value (snapshot). Placing an order after the price change uses the new price.
  - **Out of stock:** variant stock 1, order qty 2 → `CheckoutError` `OUT_OF_STOCK` with that `variantId`; stock still 1 (transaction rolled back).
  - **Pre-order limit race:** limit 20, reserved 18; run two `placeOrder` calls of qty 2 concurrently with `Promise.allSettled` → exactly one fulfilled, one rejected `PREORDER_LIMIT`; reserved = 20.
  - **Pre-order with COD** → `ADVANCE_REQUIRES_ONLINE_PAYMENT`.
  - **Double submit:** the same `checkoutId` twice → same orderNumber, one row in `orders`.
  - **Duplicate trxId:** a second order with the same BKASH trxId → `DUPLICATE_TRX`; the second order isn't created and its stock is restored.
  - Order numbers: first order `SUB-10001`, second `SUB-10002`.
  - `trackOrder` with the right phone in a different format (`+8801…`) → found; wrong phone → null.
  - `expireStaleOrders(now + 25h)` expires a pending BKASH order and restores its stock/reservation; `now + 23h` expires nothing.
- [ ] **Step 2:** Run `npx vitest run tests/server`. Expected: FAIL.
- [ ] **Step 3:** Implement `catalog.ts`, `settings.getSettings`, `notify.ts`, `orders.ts` per the rules above.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: catalog queries and order placement`.

---

### Task 8: Admin services (payments, statuses, batch arrival, CRUD, settings)

**Files:**
- Create: `src/server/admin.ts`; extend `src/server/settings.ts`
- Test: `tests/server/admin.test.ts`

**Interfaces:**
- Consumes: `allocateArrival`, `canTransition`, `statusAfterVerification`, `notifyCustomer`.
- Produces:
  ```ts
  export interface StoreSettings { deliveryFees: Record<DeliveryZone, number>; defaultAdvancePercent: number;
    bkashNumber: string; nagadNumber: string; supportPhone: string; address: string;
    facebookUrl?: string; instagramUrl?: string }
  export function getSettings(db: Db): Promise<StoreSettings>;
  export function updateSettings(db: Db, s: StoreSettings): Promise<void>;
  export function verifyPayment(db: Db, paymentId: string): Promise<void>;
  export function rejectPayment(db: Db, paymentId: string, reason: string): Promise<void>;
  export function setOrderStatus(db: Db, orderId: string, to: OrderStatus, note?: string, courierTracking?: string): Promise<void>; // throws if !canTransition; CANCELLED releases stock if not yet SHIPPED; sets refund_due = amount_paid when cancelled by the owner
  export function setBatchStatus(db: Db, batchId: string, to: 'ORDERING' | 'IN_TRANSIT'): Promise<void>;
  export interface ArrivalReport { refunds: { orderNumber: string; phone: string; amount: number; items: string[] }[]; arrivedOrders: string[] }
  export function receiveBatch(db: Db, batchId: string, received: Record<string /*variantId*/, number>): Promise<ArrivalReport>;
  export function upsertProduct(db: Db, input: ProductInput): Promise<string>;  // zod validated, variants replaced
  export function upsertCategory(db: Db, input: CategoryInput): Promise<string>;
  export function upsertBatch(db: Db, input: BatchInput): Promise<string>;
  export function dashboardStats(db: Db): Promise<{ pendingPayments: number; ordersToday: number; revenueThisMonth: number; openBatches: number }>;
  ```
- `verifyPayment`: payment → VERIFIED, `orders.amount_paid += amount`, status = `statusAfterVerification(order has non-cancelled PRE_ORDER lines whose batch is not ARRIVED)`, clear `expires_at`, notify.
- `receiveBatch` in one transaction: gather the non-cancelled PRE_ORDER lines of the batch's products from orders in WAITING_FOR_SHIPMENT; `allocateArrival`; mark unfilled lines `cancelled=true`, and per affected order add the line advance to `refund_due`, subtract `(lineTotal − lineAdvance)` from `pay_on_delivery` and `lineTotal` from `total` and `subtotal`; an order with every line cancelled → CANCELLED. Remaining orders whose pre-order lines are now all filled → ARRIVED and notify `ARRIVED`. Each variant: `stock += leftover`, `preorder_reserved = 0`. Products → `availability = IN_STOCK` (or `OUT_OF_STOCK` when the total leftover is 0) and `batch_id = null`. Batch → ARRIVED, `arrived_at = now`. Orders with refunds get notify `REFUND_DUE`.

- [ ] **Step 1: Write failing tests**
  - verify a pending BKASH pre-order payment → order WAITING_FOR_SHIPMENT, amount_paid = pay_now.
  - verify a pending BKASH in-stock payment → CONFIRMED.
  - reject → PAYMENT_REJECTED; `resubmitPayment` then works.
  - `setOrderStatus(CONFIRMED → DELIVERED)` throws; CONFIRMED → SHIPPED with a tracking code stores it.
  - **Short arrival:** three verified pre-orders on variant v (qty 4 at t1, 5 at t2, 3 at t3), `receiveBatch({v:10})` → first two ARRIVED, third CANCELLED with refund_due = its advance; report.refunds has 1 entry; v.stock = 1; product IN_STOCK; batch ARRIVED.
  - **Mixed order partly unfilled:** an order with a pre-order line on v (unfilled) and an in-stock line → not cancelled, status ARRIVED, `total` reduced by the line total, `refund_due` = line advance.
  - Settings round-trip: update fees, then `computeOrderPricing` through `placeOrder` uses the new fee.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: admin services and batch arrival`.

---

### Task 9: Admin authentication

**Files:**
- Create: `src/server/auth.ts`, `src/proxy.ts`, `src/app/admin/login/page.tsx`, `scripts/hash-password.mjs`
- Test: `tests/server/auth.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export async function signSession(email: string, secret: string, now?: Date): Promise<string>; // HS256 JWT, exp 7 days
  export async function verifySession(token: string, secret: string): Promise<{ email: string } | null>;
  export async function login(email: string, password: string): Promise<boolean>; // bcrypt compare with ADMIN_PASSWORD_HASH; sets cookie "sub_admin" httpOnly, secure in prod, sameSite lax
  export async function logout(): Promise<void>;
  export async function requireAdmin(): Promise<{ email: string }>; // redirect('/admin/login') when missing/invalid
  ```
- Env: `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET` (≥ 32 chars). `.env.example` documents them. `node scripts/hash-password.mjs <password>` prints a hash.
- `proxy.ts` (Next 16 name for middleware): for `/admin/:path*` except `/admin/login`, redirect to login when the cookie fails `verifySession`.
- Login: after 5 failed attempts from one IP within 15 minutes, refuse for 15 minutes (in-memory map is acceptable for v1).

- [ ] **Step 1: Write failing tests:** sign → verify returns the email; wrong secret → null; token signed 8 days ago → null; tampered token → null.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement auth, proxy and the login page (email, password, error message; brand styling).
- [ ] **Step 4:** Run tests. Expected: PASS. Manual check: `/admin` without a cookie redirects to `/admin/login`.
- [ ] **Step 5:** Commit `feat: owner login for admin`.

---

### Task 10: Storefront layout, home, shop and product pages

**Files:**
- Create: `src/app/(store)/layout.tsx`, `src/app/(store)/page.tsx`, `src/app/(store)/shop/page.tsx`, `src/app/(store)/shop/[category]/page.tsx`, `src/app/(store)/product/[slug]/page.tsx`, `src/components/{Header,Footer,ProductCard,AvailabilityBadge,BatchCountdown,VariantPicker,Filters}.tsx`
- Test: `tests/components/AvailabilityBadge.test.tsx`

**Interfaces:**
- Consumes: `listProducts`, `getProductBySlug`, `listCategories`, `getActiveBatch`, `getSettings`, `formatTaka`.
- Produces: `<AvailabilityBadge availability expectedArrival? />` rendering "In stock" (green), "Pre-order · arrives ~12 Jan" (amber), "Out of stock" (gray).

- [ ] **Step 1: Write failing test** (Testing Library + jsdom): PRE_ORDER with arrival `2027-01-12` shows text `Pre-order · arrives ~12 Jan`; IN_STOCK shows `In stock`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Build the pages.
  - **Header:** text logo (Step **Up** in amber, BD), search box (→ `/shop?q=`), cart icon with count, category links. Mobile: hamburger menu.
  - **Home:** hero ("Imported from China, delivered across Bangladesh"); active-batch strip with code, countdown and "Pre-order now"; category tiles; "Ready to ship" (IN_STOCK, featured first, 8); "Pre-order – arriving soon" (8); "How pre-orders work" in 4 steps (Reserve with 30% advance → We import → Arrives in Chandpur → Pay rest on delivery); trust row (bKash/Nagad, nationwide delivery, Chandpur based).
  - **Shop:** filters (category, availability, price range, sort) as URL search params; 24 per page.
  - **Product:** image gallery, price, compare-at, badge, variant picker (disables sold-out variants and variants whose pre-order limit is full), quantity 1–20, "Add to cart" / "Pre-order", and for pre-orders an advance box: "Pay ৳735 now (30%), rest on delivery". Delivery fee table from settings.
  - **Footer:** support phone, Chandpur address, policy links, social links from settings.
- [ ] **Step 4:** Run tests and `npm run build`. Expected: PASS. Run the dev server and check `/`, `/shop`, `/shop/shoes` and a product page at 360px and 1280px wide.
- [ ] **Step 5:** Commit `feat: storefront browsing pages`.

---

### Task 11: Cart, checkout, confirmation and order tracking

**Files:**
- Create: `src/lib/cart.ts`, `src/components/CartProvider.tsx`, `src/app/(store)/cart/page.tsx`, `src/app/(store)/checkout/page.tsx`, `src/app/(store)/checkout/actions.ts`, `src/app/(store)/order/[orderNumber]/page.tsx`, `src/app/(store)/track/page.tsx`
- Test: `tests/lib/cart.test.ts`

**Interfaces:**
- Consumes: `placeOrder`, `trackOrder`, `resubmitPayment`, `computeOrderPricing` (for a live preview only; the server recomputes).
- Produces:
  ```ts
  export interface CartItem { variantId: string; productSlug: string; name: string; variantLabel: string;
    image: string; unitPrice: number; qty: number; kind: LineKind; advancePercent: number }
  export type CartAction = { type: 'add'; item: CartItem } | { type: 'setQty'; variantId: string; qty: number }
    | { type: 'remove'; variantId: string } | { type: 'clear' };
  export function cartReducer(items: CartItem[], action: CartAction): CartItem[]; // add merges by variantId, caps qty at 20, qty 0 removes
  ```
  Cart is saved in `localStorage` key `stepup-cart-v1`.

- [ ] **Step 1: Write failing tests:** adding the same variant twice merges qty; qty is capped at 20; `setQty 0` removes the item; `clear` empties the cart.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
  - **Cart page:** lines grouped "Ready to ship" and "Pre-order". Mixed-cart note: "Your order ships together once pre-order items arrive."
  - **Checkout:** form (name, phone, full address, district select of the 64 districts, zone radio with fees), payment method (COD hidden when the cart has pre-order items). Live summary: subtotal, delivery, total, **Pay now**, **Pay on delivery**. For bKash/Nagad, show the merchant number from settings and the exact amount, with "Send Money" instructions, then fields for sender number and transaction ID. The hidden `checkoutId` is a uuid generated once per checkout page load. The submit button is disabled while pending. `CheckoutError` codes map to friendly messages, and the cart drops or updates `UNAVAILABLE`/`OUT_OF_STOCK` lines.
  - **Confirmation `/order/[orderNumber]`:** reachable right after checkout through a short-lived cookie holding the order number + phone (otherwise redirect to `/track`). Shows the order number, items, amounts paid and due, status, and expected arrival for pre-order lines.
  - **Track:** order number + phone form shows the status timeline from `order_events`, courier tracking, amounts. If PAYMENT_REJECTED and not expired, a resubmit form. The "not found" message is the same for a wrong phone and an unknown order.
- [ ] **Step 4:** Run tests. Expected: PASS. In the dev server, place: (a) a COD in-stock order, (b) a bKash pre-order using trxId `TEST123ABC`. Confirm the amounts match the Task 3 rules and that tracking works with `+880` phone formatting.
- [ ] **Step 5:** Commit `feat: cart, checkout and order tracking`.

---

### Task 12: Admin pages

**Files:**
- Create: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx` (dashboard), `src/app/admin/orders/page.tsx`, `src/app/admin/orders/[id]/page.tsx`, `src/app/admin/payments/page.tsx`, `src/app/admin/products/page.tsx`, `src/app/admin/products/[id]/page.tsx` (`new` for create), `src/app/admin/categories/page.tsx`, `src/app/admin/batches/page.tsx`, `src/app/admin/batches/[id]/page.tsx`, `src/app/admin/settings/page.tsx`, `src/app/admin/actions.ts`

**Interfaces:**
- Consumes: everything in `src/server/admin.ts`, `requireAdmin`.
- Every server action in `actions.ts` starts with `await requireAdmin()` and calls `revalidatePath` for the pages it affects.

- [ ] **Step 1: Write a failing test** `tests/admin/actions.test.ts`: with `requireAdmin` mocked to redirect, each exported action rejects without calling the service (iterate over the module's exports).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Build the pages.
  - **Dashboard:** the 4 stats plus a "Payments to verify" list.
  - **Payments:** pending list with order number, method, amount expected vs entered, sender, trxId, Verify / Reject (with reason).
  - **Orders:** filter by status, search by order number or phone. Detail page shows items, amounts, refund_due, timeline, allowed next statuses (from `canTransition`) and a courier tracking input.
  - **Products:** table plus a form (fields per schema, variants editor, images as URL list; if `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` and `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` are set, an upload button using the Cloudinary unsigned upload API appends the URL).
  - **Batches:** list with a status change. The detail page lists each variant with pre-ordered qty and a "received qty" input, then "Mark arrived". The resulting refund list is shown and can be copied.
  - **Settings:** form for `StoreSettings`.
  - Admin uses the same dark/amber theme with a side nav (collapsible on mobile).
- [ ] **Step 4:** Run the tests. Expected: PASS. Manual pass in the dev server: log in, verify the bKash payment from Task 11, add a product, receive batch CN-JAN27 short by one unit, and see the refund list.
- [ ] **Step 5:** Commit `feat: admin dashboard`.

---

### Task 13: Info pages, expiry cron and SEO basics

**Files:**
- Create: `src/app/(store)/{about,contact,delivery-returns,faq,how-preorders-work}/page.tsx`, `src/app/api/cron/expire/route.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/not-found.tsx`
- Test: `tests/api/cron.test.ts`

**Interfaces:**
- `GET /api/cron/expire` requires header `Authorization: Bearer ${CRON_SECRET}`, calls `expireStaleOrders`, and returns `{ expired: n }`. Without the header → 401.
- `expireStaleOrders` is also called at the start of `placeOrder` and when the admin dashboard loads, so expiry works without cron.
- Delivery & Returns page states the v1 policy from spec §9: the advance is non-refundable if the customer cancels after confirmation, and refunded in full if StepUp BD cannot deliver (including short shipments).

- [ ] **Step 1: Write failing test:** route without auth → 401; with the correct secret → 200 `{expired: 0}`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the route, pages, sitemap (products + categories), robots and per-product `generateMetadata` (title, description, first image as og:image).
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: info pages, expiry endpoint, SEO`.

---

### Task 14: Cloudflare deploy configuration and README

**Files:**
- Create: `wrangler.jsonc`, `open-next.config.ts`, `README.md`; modify `package.json` (scripts `preview`, `deploy`), `next.config.ts`

**Interfaces:**
- `npm run preview` builds with `@opennextjs/cloudflare` and runs it locally in the Workers runtime. `npm run deploy` deploys (run by the owner after `wrangler login`).
- The Cron Trigger in `wrangler.jsonc` hits the expiry endpoint hourly (a scheduled handler calling `/api/cron/expire` with `CRON_SECRET`).
- Images: `next.config.ts` sets `images.unoptimized = true` (no paid image optimisation).

- [ ] **Step 1:** Add the config. Check the current free-tier commercial-use terms and Worker size limit of Cloudflare Workers and note them in the README.
- [ ] **Step 2:** Run `npm run preview` against a Neon branch if `DATABASE_URL` is available; otherwise note that this is the owner's step. Expected: home page renders in the Workers runtime.
- [ ] **Step 3:** README covers: what the project is, local setup (`npm i`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`), env vars, creating the admin password hash, test commands, deploying (Neon project, Cloudinary preset, `wrangler secret put …`, `npm run deploy`), and the owner's open items from spec §12.
- [ ] **Step 4:** Run `npm test && npm run build`. Expected: all pass.
- [ ] **Step 5:** Commit `chore: Cloudflare deploy config and README`.
