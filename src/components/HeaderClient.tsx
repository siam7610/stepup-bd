"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "./CartProvider";

export function SearchBox({ className = "" }: { className?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/shop?q=${encodeURIComponent(q.trim())}` : "/shop");
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search shoes, phones, gadgets…"
        aria-label="Search products"
        className="w-full rounded-full border border-line bg-[#0d1017] py-2.5 pr-11 pl-4 text-sm text-gray-100 placeholder:text-gray-500 outline-none focus:border-brand-500"
      />
      <button type="submit" aria-label="Search" className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full bg-brand-500 p-2 text-slate-950 hover:bg-brand-400">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </button>
    </form>
  );
}

export function CartLink() {
  const { count, ready } = useCart();
  return (
    <Link href="/cart" className="relative inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-2 text-sm font-semibold hover:border-brand-500/60" aria-label={`Cart, ${count} items`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
      <span className="hidden sm:inline">Cart</span>
      {ready && count > 0 && (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-slate-950">{count}</span>
      )}
    </Link>
  );
}

export function MobileMenu({ categories }: { categories: { name: string; slug: string }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <div className="md:hidden">
      <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg border border-line p-2">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/70" onClick={() => setOpen(false)}>
          <nav className="ml-auto h-full w-72 bg-panel p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between">
              <span className="font-display font-bold">Menu</span>
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="text-2xl leading-none text-gray-400">×</button>
            </div>
            <ul className="space-y-1 text-sm">
              {[{ name: "All products", slug: "" }, ...categories].map((c) => (
                <li key={c.slug}>
                  <Link href={c.slug ? `/shop/${c.slug}` : "/shop"} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 hover:bg-white/5">{c.name}</Link>
                </li>
              ))}
              <li className="pt-3"><Link href="/shop?availability=PRE_ORDER" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-brand-400 hover:bg-white/5">Pre-order deals</Link></li>
              <li><Link href="/track" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 hover:bg-white/5">Track order</Link></li>
              <li><Link href="/how-preorders-work" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 hover:bg-white/5">How pre-orders work</Link></li>
            </ul>
          </nav>
        </div>
      )}
    </div>
  );
}
