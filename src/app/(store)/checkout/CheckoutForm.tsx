"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useCart } from "@/components/CartProvider";
import { btnPrimary, input, label } from "@/components/ui";
import { useCartRefresh } from "@/components/useCartRefresh";
import { DISTRICTS, suggestedZone } from "@/lib/districts";
import { formatTaka } from "@/lib/domain/money";
import { computeOrderPricing, PricingError } from "@/lib/domain/pricing";
import { DELIVERY_ZONES, ZONE_LABEL, type DeliveryZone, type PaymentMethod } from "@/lib/domain/types";
import { placeOrderAction } from "../actions";

const METHOD_STYLE: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery",
  BKASH: "bKash",
  NAGAD: "Nagad",
};

export function CheckoutForm({
  fees, bkashNumber, nagadNumber, checkoutId,
}: {
  fees: Record<DeliveryZone, number>; bkashNumber: string; nagadNumber: string; checkoutId: string;
}) {
  const router = useRouter();
  const { items, ready, dispatch } = useCart();
  const { checking, notice, recheck } = useCartRefresh();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [district, setDistrict] = useState("Chandpur");
  const [zone, setZone] = useState<DeliveryZone>("CHANDPUR");
  const hasPre = items.some((i) => i.kind === "PRE_ORDER");
  const [methodChoice, setMethod] = useState<PaymentMethod>("COD");
  const method: PaymentMethod = hasPre && methodChoice === "COD" ? "BKASH" : methodChoice;

  const pricing = useMemo(() => {
    if (!items.length) return null;
    try {
      return computeOrderPricing({ lines: items, zone, method, fees });
    } catch (e) {
      if (e instanceof PricingError) return null;
      throw e;
    }
  }, [items, zone, method, fees]);

  if (!ready || checking) return <main className="mx-auto max-w-5xl px-4 py-16 text-center text-gray-400">Checking your cart…</main>;
  if (!items.length) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-extrabold text-white">Your cart is empty</h1>
        {notice && <p className="mx-auto mt-4 max-w-lg rounded-xl bg-brand-500/10 p-3 text-sm text-brand-100">{notice}</p>}
        <Link href="/shop" className={`${btnPrimary} mt-6`}>Start shopping</Link>
      </main>
    );
  }

  const merchant = method === "BKASH" ? bkashNumber : nagadNumber;

  function submit(form: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await placeOrderAction({
        checkoutId,
        name: String(form.get("name") ?? ""),
        phone: String(form.get("phone") ?? ""),
        address: String(form.get("address") ?? ""),
        district,
        zone,
        method,
        lines: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        payment: method === "COD" ? undefined : {
          senderNumber: String(form.get("senderNumber") ?? ""),
          trxId: String(form.get("trxId") ?? ""),
        },
        expectedTotal: pricing?.total,
        expectedPayNow: pricing?.payNow,
      });
      if (res.ok) {
        dispatch({ type: "clear" });
        router.push(`/order/${res.orderNumber}`);
        return;
      }
      for (const id of res.variantIds) dispatch({ type: "remove", variantId: id });
      if (res.code === "PRICE_CHANGED") {
        recheck();
        router.refresh(); // delivery fees come from the server page
      }
      setError(res.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold text-white">Checkout</h1>
      {notice && <p role="status" className="mt-4 rounded-xl border border-brand-500/30 bg-brand-500/10 p-3 text-sm text-brand-100">{notice}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

      <form action={submit} className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-semibold text-white">1. Delivery details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className={label}>Full name</label>
                <input id="name" name="name" required minLength={2} autoComplete="name" className={input} />
              </div>
              <div>
                <label htmlFor="phone" className={label}>Mobile number</label>
                <input id="phone" name="phone" required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" className={input} />
              </div>
            </div>
            <div>
              <label htmlFor="address" className={label}>Full address</label>
              <textarea id="address" name="address" required minLength={5} rows={2} autoComplete="street-address" placeholder="House, road, area, thana" className={input} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="district" className={label}>District</label>
                <select id="district" value={district} onChange={(e) => { setDistrict(e.target.value); setZone(suggestedZone(e.target.value)); }} className={input}>
                  {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <fieldset>
                <legend className={label}>Delivery area</legend>
                <div className="grid gap-1.5">
                  {DELIVERY_ZONES.map((z) => (
                    <label key={z} className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-sm ${zone === z ? "border-brand-500 bg-brand-500/10" : "border-line"}`}>
                      <span><input type="radio" name="zone" value={z} checked={zone === z} onChange={() => setZone(z)} className="mr-2 accent-amber-500" />{ZONE_LABEL[z]}</span>
                      <span className="text-gray-300">{formatTaka(fees[z])}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-semibold text-white">2. Payment</h2>
            {hasPre && <p className="text-sm text-brand-100">Your cart has pre-order items, so an advance is paid now by bKash or Nagad.</p>}
            <div className="grid gap-2 sm:grid-cols-3">
              {(["COD", "BKASH", "NAGAD"] as PaymentMethod[]).filter((m) => !(hasPre && m === "COD")).map((m) => (
                <label key={m} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold ${method === m ? "border-brand-500 bg-brand-500/10" : "border-line"}`}>
                  <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="accent-amber-500" />
                  {METHOD_STYLE[m]}
                </label>
              ))}
            </div>
            {method !== "COD" && pricing && (
              <div className="space-y-4 rounded-xl border border-brand-500/30 bg-brand-500/5 p-4">
                <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-200">
                  <li>Open your {METHOD_STYLE[method]} app and choose <b>Send Money</b>.</li>
                  <li>Send <b className="text-brand-400">{formatTaka(pricing.payNow)}</b> to <b className="font-mono text-white">{merchant}</b>.</li>
                  <li>Enter the number you sent from and the Transaction ID (TrxID) below.</li>
                </ol>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="senderNumber" className={label}>Sent from number</label>
                    <input id="senderNumber" name="senderNumber" required inputMode="tel" placeholder="01XXXXXXXXX" className={input} />
                  </div>
                  <div>
                    <label htmlFor="trxId" className={label}>Transaction ID</label>
                    <input id="trxId" name="trxId" required pattern="[A-Za-z0-9]{6,20}" title="6–20 letters or numbers" placeholder="e.g. 9BG7XK2LQP" className={`${input} font-mono uppercase`} />
                  </div>
                </div>
                <p className="text-xs text-gray-400">We check every payment by hand. Unverified orders are cancelled after 24 hours.</p>
              </div>
            )}
          </section>
        </div>

        <aside className="h-fit space-y-3 rounded-2xl border border-line bg-panel p-5 lg:sticky lg:top-36">
          <h2 className="font-semibold text-white">Order summary</h2>
          <ul className="space-y-2 text-sm">
            {items.map((i) => (
              <li key={i.variantId} className="flex justify-between gap-3">
                <span className="text-gray-300">{i.name} <span className="text-gray-500">({i.variantLabel}) × {i.qty}</span>
                  {i.kind === "PRE_ORDER" && <span className="block text-xs text-brand-400">Pre-order</span>}
                </span>
                <span className="whitespace-nowrap">{formatTaka(i.unitPrice * i.qty)}</span>
              </li>
            ))}
          </ul>
          {pricing && (
            <dl className="space-y-1.5 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt className="text-gray-400">Subtotal</dt><dd>{formatTaka(pricing.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-400">Delivery</dt><dd>{formatTaka(pricing.deliveryFee)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatTaka(pricing.total)}</dd></div>
              <div className="mt-2 flex justify-between rounded-lg bg-brand-500/15 px-3 py-2 text-base font-bold text-brand-100"><dt>Pay now</dt><dd>{formatTaka(pricing.payNow)}</dd></div>
              <div className="flex justify-between px-3 text-gray-300"><dt>Pay on delivery</dt><dd>{formatTaka(pricing.payOnDelivery)}</dd></div>
            </dl>
          )}
          {hasPre && items.some((i) => i.kind === "IN_STOCK") && (
            <p className="text-xs text-gray-400">Everything ships together when the pre-order items arrive.</p>
          )}
          <button type="submit" disabled={pending || !pricing} className={`${btnPrimary} w-full py-3 text-base`}>
            {pending ? "Placing order…" : "Place order"}
          </button>
          <p className="text-center text-xs text-gray-500">By ordering you agree to our <Link href="/delivery-returns" className="underline">delivery &amp; returns policy</Link>.</p>
        </aside>
      </form>
    </main>
  );
}
