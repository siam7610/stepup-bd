import Link from "next/link";
import { formatArrival } from "@/components/AvailabilityBadge";
import { BatchCountdown } from "@/components/BatchCountdown";
import { ProductGrid } from "@/components/ProductCard";
import { btnGhost, btnPrimary } from "@/components/ui";
import { getDb } from "@/db/client";
import { getActiveBatch, listCategories, listProducts } from "@/server/catalog";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

const CATEGORY_IMAGE: Record<string, string> = {
  shoes: "/placeholders/shoes.svg",
  clothes: "/placeholders/clothes.svg",
  gadgets: "/placeholders/gadgets.svg",
  smartphones: "/placeholders/phones.svg",
  "computer-parts": "/placeholders/computer-parts.svg",
};

export default async function HomePage() {
  const db = await getDb();
  const [batch, categories, ready, preorders, settings] = await Promise.all([
    getActiveBatch(db),
    listCategories(db),
    listProducts(db, { availability: "IN_STOCK", limit: 8 }),
    listProducts(db, { availability: "PRE_ORDER", limit: 8 }),
    getSettings(db),
  ]);
  const advance = settings.defaultAdvancePercent;

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute -top-40 -right-32 h-[30rem] w-[30rem] rounded-full bg-brand-500/15 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-400">
              Direct from Guangzhou &amp; Shenzhen to Chandpur
            </p>
            <h1 className="font-display text-4xl leading-[1.1] font-extrabold text-white sm:text-5xl">
              Imported from China.<br />
              <span className="text-brand-500">Delivered across Bangladesh.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-gray-300">
              Shoes, clothes, gadgets, smartphones and computer parts at import prices. Buy what&apos;s in stock today, or
              reserve the next shipment with just {advance}% advance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop?availability=IN_STOCK" className={btnPrimary}>Shop ready to ship</Link>
              <Link href="/shop?availability=PRE_ORDER" className={btnGhost}>See pre-orders</Link>
            </div>
          </div>
          {batch && (
            <div className="self-center rounded-3xl border border-brand-500/30 bg-gradient-to-br from-brand-500/15 to-panel p-6 shadow-2xl">
              <p className="text-xs font-semibold tracking-widest text-brand-400 uppercase">Next shipment</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-white">{batch.name}</p>
              <p className="text-sm text-gray-400">Batch {batch.code} · expected ~{formatArrival(batch.expectedArrival)}</p>
              <div className="mt-5 rounded-2xl border border-line bg-ink/60 p-4 text-2xl">
                <BatchCountdown expectedArrival={batch.expectedArrival} />
              </div>
              <ul className="mt-5 space-y-2 text-sm text-gray-300">
                <li>✓ Reserve now with {advance}% advance by bKash or Nagad</li>
                <li>✓ Pay the rest when it reaches your door</li>
                <li>✓ Full refund if we can&apos;t deliver</li>
              </ul>
              <Link href="/shop?availability=PRE_ORDER" className={`${btnPrimary} mt-6 w-full`}>Pre-order from this batch</Link>
            </div>
          )}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 pt-12">
        <h2 className="mb-5 font-display text-2xl font-bold text-white">Shop by category</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((c) => (
            <Link key={c.id} href={`/shop/${c.slug}`} className="card-hover group flex items-center gap-3 rounded-2xl border border-line bg-panel p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CATEGORY_IMAGE[c.slug] ?? "/placeholders/gadgets.svg"} alt="" className="h-14 w-14 rounded-xl" />
              <span className="text-sm font-semibold text-white group-hover:text-brand-400">{c.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {ready.items.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-14">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Ready to ship</h2>
              <p className="text-sm text-gray-400">In stock in Chandpur. Delivered in 1–3 days.</p>
            </div>
            <Link href="/shop?availability=IN_STOCK" className="text-sm font-semibold text-brand-400 hover:text-brand-100">View all →</Link>
          </div>
          <ProductGrid items={ready.items} />
        </section>
      )}

      {preorders.items.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-14">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Pre-order · arriving soon</h2>
              <p className="text-sm text-gray-400">Reserve today with a small advance. Limited slots per shipment.</p>
            </div>
            <Link href="/shop?availability=PRE_ORDER" className="text-sm font-semibold text-brand-400 hover:text-brand-100">View all →</Link>
          </div>
          <ProductGrid items={preorders.items} />
        </section>
      )}

      {/* How pre-orders work */}
      <section className="mx-auto max-w-7xl px-4 pt-16">
        <div className="rounded-3xl border border-line bg-panel p-6 sm:p-10">
          <h2 className="font-display text-2xl font-bold text-white">How pre-orders work</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Reserve", `Pay ${advance}% advance by bKash or Nagad. Your item is held for you.`],
              ["We import", "We order from trusted suppliers in China and ship by air cargo."],
              ["Arrives in Chandpur", "We check every item and let you know it has arrived."],
              ["Pay the rest", "Pay the remaining amount when it's delivered to your door."],
            ].map(([title, text], i) => (
              <li key={title} className="rounded-2xl border border-line bg-ink/50 p-5">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-500 font-bold text-slate-950">{i + 1}</span>
                <h3 className="mt-3 font-semibold text-white">{title}</h3>
                <p className="mt-1 text-sm text-gray-400">{text}</p>
              </li>
            ))}
          </ol>
          <Link href="/how-preorders-work" className="mt-6 inline-block text-sm font-semibold text-brand-400 hover:text-brand-100">Read the full pre-order policy →</Link>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto grid max-w-7xl gap-3 px-4 pt-10 sm:grid-cols-3">
        {[
          ["bKash & Nagad", "Pay the way you already do. Cash on Delivery for in-stock items."],
          ["Nationwide delivery", `Chandpur ৳${settings.deliveryFees.CHANDPUR} · Dhaka ৳${settings.deliveryFees.INSIDE_DHAKA} · elsewhere ৳${settings.deliveryFees.OUTSIDE_DHAKA}`],
          ["Based in Chandpur", `Real people, real shop. Call us on ${settings.supportPhone}.`],
        ].map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-line bg-panel p-5">
            <p className="font-semibold text-white">{t}</p>
            <p className="mt-1 text-sm text-gray-400">{d}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
