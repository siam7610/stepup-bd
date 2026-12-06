import Link from "next/link";
import { formatTaka } from "@/lib/domain/money";
import type { ProductCard as Card } from "@/server/catalog";
import { AvailabilityBadge } from "./AvailabilityBadge";

export function ProductCard({ p }: { p: Card }) {
  const off = p.compareAtPrice && p.compareAtPrice > p.price ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;
  return (
    <Link href={`/product/${p.slug}`} className="card-hover group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="relative aspect-square overflow-hidden bg-[#0d1017]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        {off > 0 && <span className="absolute top-2.5 left-2.5 rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-slate-950">-{off}%</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <AvailabilityBadge availability={p.availability} expectedArrival={p.expectedArrival} className="self-start" />
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-white">{p.name}</h3>
        <div className="mt-auto flex items-baseline gap-2">
          <span className="font-display text-lg font-bold text-white">{formatTaka(p.price)}</span>
          {off > 0 && <span className="text-xs text-gray-500 line-through">{formatTaka(p.compareAtPrice!)}</span>}
        </div>
        {p.availability === "PRE_ORDER" && (
          <p className="text-xs text-gray-400">Pay {p.effectiveAdvancePercent}% now, rest on delivery</p>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ items }: { items: Card[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => <ProductCard key={p.id} p={p} />)}
    </div>
  );
}
