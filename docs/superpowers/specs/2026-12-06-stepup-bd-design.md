# StepUp BD — E-Commerce Website Design

Date: 2026-12-06
Status: Reviewed — awaiting owner approval

## 1. Intent and why

StepUp BD is a business in **Chandpur, Bangladesh** that imports products from China
(shoes, clothes, electronic gadgets, smartphones, computer parts) and sells them to
customers across Bangladesh.

Imports take weeks, so most products are not on the shelf when a customer wants them.
The owner wants to **sell before the stock arrives (pre-orders)** as well as sell what is
already in stock, without carrying the risk of customers backing out after the owner has
paid the Chinese supplier. The site exists to:

- Let customers browse, order in-stock items, and reserve pre-order items.
- Secure a **partial advance** on pre-orders so cancellations don't cost the owner money.
- Give the owner one place to manage products, shipment batches, orders and payments.

The owner is learning web development and chose a **custom-built site** they own and can
extend, over WooCommerce or Shopify.

## 2. Goals

1. A public storefront: home, category listing, search, product page, cart, checkout,
   order confirmation, order tracking.
2. Two product availability states, clearly shown everywhere a product appears:
   - **In stock** — ships in a few days.
   - **Pre-order** — belongs to an import batch; shows expected arrival date.
3. **Import batches** (e.g. `CN-DEC26`): a named shipment with status and expected arrival
   date. Pre-order products are attached to a batch.
4. **Partial advance for pre-orders**: default 30%, overridable per product. Advance paid via
   bKash or Nagad; the balance is paid on delivery.
5. **In-stock payment**: Cash on Delivery (COD) or full bKash/Nagad payment.
6. **Admin dashboard** (owner only) to manage products, categories, batches, orders and
   payment verification.
7. When a batch is marked **Arrived**, its products become in-stock (stock quantity entered by
   the owner) and every pre-order on that batch moves to "Arrived – awaiting dispatch", with
   the customer notified.
8. Customers can track an order using **order number + phone number** (no account needed).
9. Works well on mobile phones (most Bangladeshi shoppers are on mobile).

## 3. Non-goals (v1)

- Customer accounts and login. Checkout is guest-only by phone number.
- Automatic bKash/Nagad payment gateway (needs a merchant API account; planned for later).
- Courier API integration (Steadfast/Pathao). The owner books couriers manually and pastes
  the tracking code into the order.
- Bangla language version (planned later; text should not be hard-coded in a way that
  prevents it).
- Wishlist, product comparison, reviews, coupons, loyalty points, multi-vendor.
- Inventory sync with any Chinese supplier platform (1688, Alibaba).

## 4. Anti-goals (failure even if it "works")

- A customer cannot tell whether an item is in stock or pre-order, or when it arrives.
- A pre-order is accepted without an advance payment being recorded.
- Prices or totals shown to the customer differ from what is stored on the order
  (prices must be snapshotted on the order at checkout time).
- Anyone other than the owner can reach admin pages or admin API actions.
- The site is slow or broken on a mid-range Android phone on mobile data.

## 5. Constraints

- **Currency:** BDT only, displayed as `৳1,250`. Store amounts as whole taka integers.
- **Phone numbers:** Bangladeshi mobile format `01XXXXXXXXX` (11 digits, starts `01[3-9]`).
  Accept `+880` prefix and normalise.
- **Budget:** free tiers only to start (host, Neon Postgres, Cloudinary). Owner confirmed.
- **Brand look:** keep the existing mockup's look — dark background (`#090a0f`),
  amber accent (`#f59e0b` / `#fbbf24`), fonts Inter (body) and Plus Jakarta Sans (headings).
  Reference: `Projects/stepup_bd_your_style_delivered_china_to_bangladesh_imported_shoes_clothes_gadgets.html`.
- **Support phone:** `+880 1629750039` (from the earlier static site).

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| WordPress + WooCommerce | Most common in BD, ready plugins for bKash, pre-order deposits, couriers. Generic; plugin upkeep. | Not chosen |
| Shopify | Polished, no hosting. ~$39+/month, BD payments and partial pre-order payments depend on paid apps. | Not chosen |
| **Custom Next.js + Postgres** | Full ownership and a flow shaped exactly around batches and partial advances. More build time; changes need code. | **Chosen by owner** — they are learning web development and want to own the code. |

## 7. Decided technical approach

These are Claude's calls, stated to the owner and not objected to:

- **Framework:** Next.js (App Router) with TypeScript, server components, server actions.
- **Styling:** Tailwind CSS with the brand tokens above.
- **Database:** PostgreSQL (Neon free tier) via Prisma ORM.
- **Images:** Cloudinary (upload from admin; store URL on product).
- **Hosting:** a free host whose free tier allows commercial use — planned target is
  **Cloudflare Workers** (Next.js via the OpenNext adapter) with Neon's serverless driver.
  Vercel Hobby is ruled out (non-commercial only). Re-check the host's current free-tier
  terms before the first deploy. Owner decision: no paid hosting for now.
- **Admin auth:** single owner account; email + password stored as a hash in env/DB,
  session cookie (e.g. Auth.js credentials provider or a small signed-cookie session).
- **Notifications:** v1 shows status on the tracking page; SMS notification behind an
  interface (`notifyCustomer(order, event)`) with a console/no-op implementation, so an
  SMS provider (e.g. a BD SMS gateway) can be plugged in later.

## 8. Data model (outline)

- **Category** — name, slug, parent (optional, for e.g. Electronics › Smartphones).
- **Product** — name, slug, description, category, images[], price (৳), compare-at price
  (optional), `availability` (`IN_STOCK` | `PRE_ORDER` | `OUT_OF_STOCK`), stock quantity,
  `batchId` (when pre-order), `advancePercent` (nullable → default 30), variants.
- **Variant** — product, label (e.g. "Size 42", "Black / 128GB"), optional price override,
  stock. Shoes and clothes need size; phones need colour/storage.
- **Batch** — code (`CN-DEC26`), name, status (`ORDERING` → `IN_TRANSIT` → `ARRIVED`),
  expected arrival date, notes.
- **Order** — order number (human friendly, e.g. `SUB-10234`), customer name, phone,
  address, district, delivery zone, items (snapshot: name, variant, unit price, qty, type
  in-stock/pre-order), subtotal, delivery fee, total, advance due, amount paid, balance due,
  payment method, status, courier tracking code, timestamps.
- **Payment** — order, method (bKash/Nagad/COD), amount, sender number, transaction ID,
  status (`PENDING_VERIFICATION` | `VERIFIED` | `REJECTED`), verified at.
- **Setting** — delivery fees per zone, default advance %, bKash/Nagad merchant numbers,
  store contact info.

## 9. Key flows

### Checkout
1. Cart holds items; each item is tagged in-stock or pre-order.
2. Customer enters name, phone, full address, district, and picks delivery zone:
   **Chandpur**, **Inside Dhaka**, **Outside Dhaka** (fees set in admin settings).
3. Payment:
   - Cart has **only in-stock** items → COD, or full payment by bKash/Nagad.
   - Cart has **any pre-order** item → advance required = sum of each pre-order line ×
     its advance % (rounded up to whole taka). In-stock lines in the same cart may be COD.
     Delivery fee is collected on delivery.
4. For bKash/Nagad: show the merchant number and exact amount; customer sends money,
   then enters their sender number and transaction ID.
5. Order created with status **Pending payment verification** (or **Confirmed** for pure COD).
6. Confirmation page shows order number, what was paid, balance due, and expected
   arrival for pre-order items.

**Mixed carts:** one order, ships when everything is ready (v1). The checkout page says so.

### Order statuses
`PENDING_VERIFICATION` → `CONFIRMED` → (pre-order: `WAITING_FOR_SHIPMENT` → `ARRIVED`)
→ `SHIPPED` → `DELIVERED`; plus `CANCELLED`. Each change is timestamped and shown on the
tracking page.

### Batch arrival
Owner marks batch **Arrived** → for each product in the batch, owner confirms received
quantity → products become `IN_STOCK` with that quantity → all orders containing those
items move to `ARRIVED` (if all their items are ready) → `notifyCustomer` called.

### Cancellations and refunds (v1 policy, shown on site)
Advance is non-refundable if the customer cancels after the order is confirmed; refunded
in full if StepUp BD cannot deliver. Admin can mark an order cancelled and record a refund
note. Exact wording is the owner's to finalise.

## 10. Pages

**Storefront:** Home (hero, current batch with countdown to arrival, categories, in-stock
picks, pre-order picks, "how pre-orders work"), Category/Shop with filters (category,
availability, price), Search, Product detail (images, variants, availability badge,
arrival date, advance amount), Cart, Checkout, Order confirmation, Track order, static
pages (About, Contact with Chandpur address, Delivery & Returns policy, FAQ).

**Admin (`/admin`):** Dashboard (orders awaiting verification, revenue, open batches),
Products (CRUD, images, variants), Categories, Batches (create, status change, arrival
flow), Orders (list/filter, detail, status changes, tracking code), Payments
(verify/reject), Settings.

## 10a. Decisions settled after builder review (Claude's calls)

- **Availability lives on the product; stock lives on the variant.** A pre-order product's
  variants all come in the same batch. On arrival the owner enters received quantity
  **per variant**.
- **Short arrivals (owner decision):** pre-orders are filled **first come, first served** by
  order time. If fewer units arrive than were pre-ordered, the unfilled orders (or lines) are
  cancelled and their **advance is refunded in full**; the owner sees a list of who to refund.
  Received quantity is the total received: pre-ordered units are allocated first, and only the
  remainder becomes sellable stock.
- **Pre-order limit (owner decision):** each pre-order product/variant has an optional
  maximum pre-order quantity; the site stops accepting pre-orders once it is reached.
- **Stock is held when an order is placed**, including orders awaiting payment verification.
  An order whose bKash/Nagad payment is not verified within **24 hours** is cancelled
  automatically by a scheduled job, and its stock is released. Rejected payments put the order
  in `PAYMENT_REJECTED`; the customer can submit a new transaction ID from the tracking page
  within the same 24h window. Statuses added: `PAYMENT_REJECTED`, `EXPIRED`.
- **Amounts:**
  - In-stock, paid in full online: product subtotal **plus delivery fee**.
  - In-stock, COD: everything collected on delivery.
  - Pre-order advance: computed **per line** (line total × advance %), each rounded **up**
    to whole taka, then summed. Only pre-order lines need an advance. In-stock lines in a
    mixed cart and the delivery fee are collected on delivery.
  - All amounts are calculated in one shared pricing module, stored on the order, and unit tested.

## 11. Left to the builder

- Exact component structure, file layout, and library choices within the stack above.
- Order number format details, slug generation, image sizes.
- Filter/sort UX details and pagination approach.
- Seed data: a handful of realistic sample products across the five categories and one
  open batch, so the site looks real before the owner adds products.
- Test strategy (pricing/advance calculation and order state transitions must be unit
  tested).

## 12. Open items for the owner (not blocking v1 build)

- bKash/Nagad merchant numbers (placeholder until provided).
- Delivery fees per zone (placeholder: Chandpur ৳60, Inside Dhaka ৳80, Outside Dhaka ৳130).
- Shop address in Chandpur, social links, logo (text logo "StepUp BD" until provided).
- Final cancellation/refund policy wording.
