# StepUp BD — online store

The website for StepUp BD, Chandpur. It sells shoes, clothes, gadgets, smartphones and computer parts imported from China.

- **In-stock items:** Cash on Delivery, or full payment by bKash/Nagad.
- **Pre-order items:** each belongs to an import batch (e.g. `CN-JAN27`). The customer pays an advance (30% by default, set per product) and the rest on delivery.
- **Owner dashboard** at `/admin`: verify payments, manage orders, products, batches and settings, and receive a shipment. When a shipment arrives, earliest pre-orders are filled first and the rest are listed for refund.

Design: `docs/superpowers/specs/2026-12-06-stepup-bd-design.md` · Build plan: `docs/superpowers/plans/2026-12-06-stepup-bd-store.md`

## Run it on your computer

You need Node.js 20 or newer.

```powershell
npm install
npm run dev
```

Open http://localhost:3000. The first start creates a local database in `.data/pglite` and fills it with 12 sample products. No database account is needed.

**Owner dashboard:** http://localhost:3000/admin. The local login is in `.env.local` (this file is never committed). To change the password:

```powershell
node scripts/hash-password.mjs "your-new-password"
```

Put the output in `.env.local` as `ADMIN_PASSWORD_HASH=...`, with every `$` written as `\$`, then restart `npm run dev`.

To start over with fresh sample data, stop the server and delete the `.data` folder.

## Tests

```powershell
npm test
```

The money rules (advance, delivery, rounding), order statuses, short-shipment refunds, double-click protection, reused transaction IDs and pre-order limits are all covered.

## Settings to change before going live

In `/admin/settings`:

- bKash and Nagad **merchant numbers** (placeholders are `01XXXXXXXXX`)
- delivery fees (defaults: Chandpur ৳60, inside Dhaka ৳80, outside Dhaka ৳130)
- support phone, shop address, Facebook/Instagram links

Also review the wording on `/delivery-returns` and `/faq`. The refund and exchange rules there are a first draft.

## Going live (free): Cloudflare Workers + Neon + Cloudinary

Vercel's free plan doesn't allow business sites. Cloudflare Workers' free plan does; check https://developers.cloudflare.com/workers/platform/pricing/ before you launch. The site's built bundle is about 1.5 MB compressed, under the free 3 MB Worker limit.

1. **Database — Neon (free).** Create a project at https://neon.tech and copy the connection string. Then load the tables (and the sample data, if you want it):
   ```powershell
   $env:DATABASE_URL="postgres://..."; npm run db:migrate
   $env:DATABASE_URL="postgres://..."; npm run db:seed
   ```
2. **Images — Cloudinary (optional, free).** Create an *unsigned upload preset*. Put `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` and `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` in `.env.local` before building. Without them, you add product images by pasting a URL.
3. **Cloudflare.** Sign in with `npx wrangler login`, then set the secrets:
   ```powershell
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD_HASH
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put CRON_SECRET
   ```
   `SESSION_SECRET` needs at least 32 random characters. Set `NEXT_PUBLIC_SITE_URL` in `wrangler.jsonc` to your real address.
4. **Deploy:** `npm run deploy`. OpenNext warns that Windows builds can be unreliable. If the deployed site misbehaves, deploy from WSL or a GitHub Action instead.

An hourly Cloudflare cron calls `/api/cron/expire` to cancel online orders that weren't verified within 24 hours. Checkout and the admin dashboard also run this check.

## How the code is organised

| Folder | What's in it |
|---|---|
| `src/lib/domain/` | Pure business rules: pricing, order statuses, arrival allocation, phone/money formatting |
| `src/server/` | Database work: catalog, orders, admin, settings, login |
| `src/db/` | Drizzle schema, database connection, sample data |
| `src/app/(store)/` | Customer pages |
| `src/app/admin/` | Owner dashboard |
| `tests/` | Vitest tests |

Customer notifications go through `src/server/notify.ts`. Right now they only log. Connect an SMS gateway there later.
