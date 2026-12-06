import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvailabilityBadge, formatArrival } from "@/components/AvailabilityBadge";
import { BuyBox } from "@/components/BuyBox";
import { ProductGallery } from "@/components/ProductGallery";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { DELIVERY_ZONES, ZONE_LABEL } from "@/lib/domain/types";
import { getProductBySlug } from "@/server/catalog";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProductBySlug(await getDb(), (await params).slug);
  if (!p) return { title: "Product not found" };
  return {
    title: p.name,
    description: p.description.slice(0, 160),
    openGraph: { title: p.name, description: p.description.slice(0, 160), images: [p.image] },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const db = await getDb();
  const [p, settings] = await Promise.all([getProductBySlug(db, (await params).slug), getSettings(db)]);
  if (!p) notFound();
  const off = p.compareAtPrice && p.compareAtPrice > p.price ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <nav className="mb-5 text-xs text-gray-500">
        <Link href="/" className="hover:text-white">Home</Link> / <Link href={`/shop/${p.category.slug}`} className="hover:text-white">{p.category.name}</Link> / <span className="text-gray-400">{p.name}</span>
      </nav>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <ProductGallery images={p.images} name={p.name} />
        <div>
          <AvailabilityBadge availability={p.availability} expectedArrival={p.expectedArrival} />
          <h1 className="mt-3 font-display text-3xl font-extrabold text-white">{p.name}</h1>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="font-display text-3xl font-bold text-white">{formatTaka(p.price)}</span>
            {off > 0 && (
              <>
                <span className="text-gray-500 line-through">{formatTaka(p.compareAtPrice!)}</span>
                <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-slate-950">Save {off}%</span>
              </>
            )}
          </div>
          {p.availability === "PRE_ORDER" && p.batch && (
            <p className="mt-2 text-sm text-gray-400">
              Coming in batch <span className="font-semibold text-gray-200">{p.batch.code}</span> · expected around {formatArrival(p.batch.expectedArrival)}
            </p>
          )}
          <div className="mt-6"><BuyBox product={p} /></div>

          <div className="mt-8 rounded-2xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold text-white">Delivery</h2>
            <ul className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
              {DELIVERY_ZONES.map((z) => (
                <li key={z} className="rounded-xl bg-ink/60 p-2.5">
                  <span className="block text-gray-400">{ZONE_LABEL[z]}</span>
                  <span className="font-semibold text-white">{formatTaka(settings.deliveryFees[z])}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-gray-400">
              {p.availability === "PRE_ORDER"
                ? "Pre-orders ship as soon as the batch reaches Chandpur. Advance by bKash or Nagad."
                : "In-stock items ship in 1–3 days. Cash on Delivery available."}
            </p>
          </div>

          {p.description && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-white">About this product</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-gray-300">{p.description}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
