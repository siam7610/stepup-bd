import Link from "next/link";
import { Suspense } from "react";
import type { Batch, Category } from "@/server/catalog";
import { formatArrival } from "./AvailabilityBadge";
import { CartLink, MobileMenu, SearchBox } from "./HeaderClient";
import { Logo } from "./Logo";

export function Header({ categories, batch, supportPhone }: { categories: Category[]; batch: Batch | null; supportPhone: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur-md">
      <div className="border-b border-line/70 bg-gradient-to-r from-brand-500/15 via-transparent to-emerald-500/10 text-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5">
          {batch ? (
            <Link href="/shop?availability=PRE_ORDER" className="flex items-center gap-2 text-gray-300 hover:text-white">
              <span className="rounded-full border border-brand-500/40 bg-brand-500/15 px-2 py-0.5 font-bold text-brand-400">{batch.code}</span>
              <span className="truncate">Pre-order now · arrives ~{formatArrival(batch.expectedArrival)}</span>
            </Link>
          ) : (
            <span className="text-gray-400">Imported from China · Delivered across Bangladesh</span>
          )}
          <a href={`tel:${supportPhone.replace(/\s/g, "")}`} className="hidden shrink-0 text-gray-400 hover:text-white sm:inline">Call {supportPhone}</a>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6">
        <Logo />
        <Suspense fallback={<div className="hidden flex-1 md:block" />}>
          <SearchBox className="hidden flex-1 md:block" />
        </Suspense>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Link href="/track" className="hidden rounded-full px-3 py-2 text-sm text-gray-300 hover:text-white md:inline">Track order</Link>
          <CartLink />
          <MobileMenu categories={categories} />
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <Suspense fallback={null}><SearchBox /></Suspense>
      </div>
      <nav className="hidden border-t border-line/70 md:block" aria-label="Categories">
        <ul className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 text-sm">
          <li><Link href="/shop" className="block px-3 py-2.5 text-gray-300 hover:text-white">All</Link></li>
          {categories.map((c) => (
            <li key={c.id}><Link href={`/shop/${c.slug}`} className="block px-3 py-2.5 whitespace-nowrap text-gray-300 hover:text-white">{c.name}</Link></li>
          ))}
          <li className="ml-auto"><Link href="/shop?availability=PRE_ORDER" className="block px-3 py-2.5 font-semibold text-brand-400 hover:text-brand-100">Pre-order deals →</Link></li>
        </ul>
      </nav>
    </header>
  );
}
