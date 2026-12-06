"use client";

import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import { btnGhost, btnPrimary } from "@/components/ui";
import { useCartRefresh } from "@/components/useCartRefresh";
import type { CartItem } from "@/lib/cart";
import { ceilPercent, formatTaka } from "@/lib/domain/money";
import { MAX_QTY } from "@/lib/domain/pricing";

function Line({ item }: { item: CartItem }) {
  const { dispatch } = useCart();
  return (
    <li className="flex gap-3 p-4">
      <Link href={`/product/${item.productSlug}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#0d1017]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.image} alt="" className="h-full w-full object-cover" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex justify-between gap-2">
          <Link href={`/product/${item.productSlug}`} className="line-clamp-2 text-sm font-semibold text-white hover:text-brand-400">{item.name}</Link>
          <p className="font-semibold whitespace-nowrap">{formatTaka(item.unitPrice * item.qty)}</p>
        </div>
        <p className="text-xs text-gray-400">{item.variantLabel} · {formatTaka(item.unitPrice)} each</p>
        {item.kind === "PRE_ORDER" && (
          <p className="mt-0.5 text-xs text-brand-400">Advance {item.advancePercent}%: {formatTaka(ceilPercent(item.unitPrice * item.qty, item.advancePercent))}</p>
        )}
        <div className="mt-auto flex items-center gap-3 pt-2">
          <div className="flex items-center rounded-lg border border-line">
            <button aria-label="Decrease quantity" className="px-2.5 py-1" onClick={() => dispatch({ type: "setQty", variantId: item.variantId, qty: item.qty - 1 })}>−</button>
            <span className="w-7 text-center text-sm">{item.qty}</span>
            <button aria-label="Increase quantity" className="px-2.5 py-1 disabled:opacity-30" disabled={item.qty >= MAX_QTY} onClick={() => dispatch({ type: "setQty", variantId: item.variantId, qty: item.qty + 1 })}>+</button>
          </div>
          <button className="text-xs text-gray-400 hover:text-red-300" onClick={() => dispatch({ type: "remove", variantId: item.variantId })}>Remove</button>
        </div>
      </div>
    </li>
  );
}

export function CartView() {
  const { items, ready } = useCart();
  const { notice } = useCartRefresh();
  const ready2ship = items.filter((i) => i.kind === "IN_STOCK");
  const pre = items.filter((i) => i.kind === "PRE_ORDER");
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const advance = pre.reduce((s, i) => s + ceilPercent(i.unitPrice * i.qty, i.advancePercent), 0);

  if (!ready) return <main className="mx-auto max-w-5xl px-4 py-16 text-center text-gray-400">Loading your cart…</main>;
  if (!items.length) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-extrabold text-white">Your cart is empty</h1>
        {notice && <p className="mx-auto mt-4 max-w-lg rounded-xl bg-brand-500/10 p-3 text-sm text-brand-100">{notice}</p>}
        <Link href="/shop" className={`${btnPrimary} mt-6`}>Start shopping</Link>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold text-white">Your cart</h1>
      {notice && <p role="status" className="mt-4 rounded-xl border border-brand-500/30 bg-brand-500/10 p-3 text-sm text-brand-100">{notice}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {ready2ship.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-emerald-300">Ready to ship</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">{ready2ship.map((i) => <Line key={i.variantId} item={i} />)}</ul>
            </section>
          )}
          {pre.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-brand-400">Pre-order</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">{pre.map((i) => <Line key={i.variantId} item={i} />)}</ul>
            </section>
          )}
          {pre.length > 0 && ready2ship.length > 0 && (
            <p className="rounded-xl border border-line bg-panel p-3 text-sm text-gray-300">
              Your order ships together once the pre-order items arrive. Want the in-stock items sooner? Order them separately.
            </p>
          )}
        </div>
        <aside className="h-fit space-y-3 rounded-2xl border border-line bg-panel p-5 lg:sticky lg:top-36">
          <div className="flex justify-between text-sm"><span className="text-gray-400">Subtotal</span><span className="font-semibold">{formatTaka(subtotal)}</span></div>
          <p className="text-xs text-gray-400">Delivery is calculated at checkout.</p>
          {pre.length > 0 && (
            <div className="rounded-xl bg-brand-500/10 p-3 text-sm">
              <p className="font-semibold text-brand-100">Pay now: {formatTaka(advance)}</p>
              <p className="text-xs text-gray-300">Pre-order advance by bKash or Nagad. The rest on delivery.</p>
            </div>
          )}
          <Link href="/checkout" className={`${btnPrimary} w-full py-3`}>Checkout</Link>
          <Link href="/shop" className={`${btnGhost} w-full`}>Keep shopping</Link>
        </aside>
      </div>
    </main>
  );
}
