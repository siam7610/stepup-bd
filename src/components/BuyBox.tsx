"use client";

import Link from "next/link";
import { useState } from "react";
import { ceilPercent, formatTaka } from "@/lib/domain/money";
import { MAX_QTY } from "@/lib/domain/pricing";
import type { Availability } from "@/lib/domain/types";
import type { VariantView } from "@/server/catalog";
import { useCart } from "./CartProvider";
import { btnGhost, btnPrimary } from "./ui";

export function BuyBox({
  product,
}: {
  product: {
    slug: string; name: string; image: string; availability: Availability;
    effectiveAdvancePercent: number; variants: VariantView[];
  };
}) {
  const { dispatch } = useCart();
  const firstAvailable = product.variants.find((v) => v.available) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const v = product.variants.find((x) => x.id === variantId);
  const isPre = product.availability === "PRE_ORDER";
  const maxQty = !v ? 1
    : product.availability === "IN_STOCK" ? Math.min(MAX_QTY, v.stock)
    : v.preorderRemaining != null ? Math.min(MAX_QTY, v.preorderRemaining) : MAX_QTY;
  const canBuy = !!v && v.available && product.availability !== "OUT_OF_STOCK";
  const showPicker = product.variants.length > 1 || (product.variants[0] && product.variants[0].label !== "Standard");

  function add() {
    if (!v || !canBuy) return;
    dispatch({
      type: "add",
      item: {
        variantId: v.id, productSlug: product.slug, name: product.name, variantLabel: v.label, image: product.image,
        unitPrice: v.price, qty, kind: isPre ? "PRE_ORDER" : "IN_STOCK", advancePercent: product.effectiveAdvancePercent,
      },
    });
    setAdded(true);
  }

  return (
    <div className="space-y-5">
      {showPicker && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-gray-300">Choose: <span className="text-white">{v?.label}</span></legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={!x.available}
                onClick={() => { setVariantId(x.id); setQty(1); setAdded(false); }}
                aria-pressed={x.id === variantId}
                className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition ${
                  x.id === variantId ? "border-brand-500 bg-brand-500/15 text-brand-100"
                  : "border-line bg-panel text-gray-200 hover:border-gray-500"
                } disabled:cursor-not-allowed disabled:opacity-35 disabled:line-through`}
              >
                {x.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {v && v.price !== product.variants[0]?.price && <p className="text-lg font-bold text-white">{formatTaka(v.price)}</p>}

      {canBuy && (
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-300">Quantity</span>
          <div className="flex items-center rounded-xl border border-line bg-panel">
            <button type="button" aria-label="Decrease quantity" className="px-3 py-2 text-lg disabled:opacity-30" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>−</button>
            <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
            <button type="button" aria-label="Increase quantity" className="px-3 py-2 text-lg disabled:opacity-30" disabled={qty >= maxQty} onClick={() => setQty(qty + 1)}>+</button>
          </div>
          {product.availability === "IN_STOCK" && v && v.stock <= 5 && <span className="text-xs text-brand-400">Only {v.stock} left</span>}
          {isPre && v?.preorderRemaining != null && <span className="text-xs text-brand-400">{v.preorderRemaining} pre-order slots left</span>}
        </div>
      )}

      {isPre && v && canBuy && (
        <div className="rounded-2xl border border-brand-500/30 bg-brand-500/10 p-4 text-sm">
          <p className="font-semibold text-brand-100">
            Pay {formatTaka(ceilPercent(v.price * qty, product.effectiveAdvancePercent))} now ({product.effectiveAdvancePercent}% advance)
          </p>
          <p className="mt-0.5 text-gray-300">
            The remaining {formatTaka(v.price * qty - ceilPercent(v.price * qty, product.effectiveAdvancePercent))} plus delivery is paid when it arrives.
          </p>
        </div>
      )}

      {canBuy ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={add} className={`${btnPrimary} flex-1 py-3 text-base`}>
            {isPre ? "Pre-order now" : "Add to cart"}
          </button>
          {added && <Link href="/cart" className={`${btnGhost} flex-1 py-3`}>Added ✓ · View cart</Link>}
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-panel p-4 text-sm text-gray-300">
          {isPre ? "Pre-order slots for this option are full." : "Sold out right now. Check back after the next shipment."}
        </p>
      )}
    </div>
  );
}
