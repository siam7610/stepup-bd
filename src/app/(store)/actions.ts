"use server";

import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { normalizeBdPhone } from "@/lib/domain/phone";
import { getCartVariants, type CartVariantInfo } from "@/server/catalog";
import { CheckoutError, placeOrder, resubmitPayment, trackOrder, type CheckoutInput, type OrderView } from "@/server/orders";

const LAST_ORDER_COOKIE = "sub_last_order";

export async function refreshCartAction(variantIds: string[]): Promise<Record<string, CartVariantInfo | null>> {
  return getCartVariants(await getDb(), variantIds.slice(0, 50));
}

export type PlaceOrderResult =
  | { ok: true; orderNumber: string }
  | { ok: false; message: string; code: string; variantIds: string[] };

const FRIENDLY: Record<string, string> = {
  UNAVAILABLE: "Some items in your cart are no longer available. We've updated your cart.",
  OUT_OF_STOCK: "Some items don't have enough stock left. We've updated your cart.",
  PREORDER_LIMIT: "Pre-order slots for an item just filled up. We've updated your cart.",
  DUPLICATE_TRX: "This transaction ID was already used for another order. Please check it.",
  ADVANCE_REQUIRES_ONLINE_PAYMENT: "Pre-order items need an advance payment by bKash or Nagad.",
  EMPTY_CART: "Your cart is empty.",
  PRICE_CHANGED: "Prices changed while you were checking out. We've updated your cart. Please check the new total before ordering.",
};

export async function placeOrderAction(input: CheckoutInput): Promise<PlaceOrderResult> {
  try {
    const { orderNumber } = await placeOrder(await getDb(), input);
    (await cookies()).set(LAST_ORDER_COOKIE, `${orderNumber}|${normalizeBdPhone(input.phone) ?? ""}`, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60,
    });
    return { ok: true, orderNumber };
  } catch (e) {
    if (e instanceof CheckoutError) {
      return {
        ok: false,
        code: e.code,
        message: e.code === "INVALID_INPUT" ? e.message : (FRIENDLY[e.code] ?? e.message),
        variantIds: e.details?.map((d) => d.variantId) ?? [],
      };
    }
    console.error(e);
    return { ok: false, code: "SERVER", message: "Something went wrong placing your order. Please try again.", variantIds: [] };
  }
}

export type TrackState = { view?: OrderView; error?: string; orderNumber?: string; phone?: string };

export async function trackOrderAction(_prev: TrackState, form: FormData): Promise<TrackState> {
  const orderNumber = String(form.get("orderNumber") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  if (!orderNumber || !phone) return { error: "Enter your order number and phone number.", orderNumber, phone };
  const view = await trackOrder(await getDb(), orderNumber, phone);
  if (!view) return { error: "We couldn't find an order with that number and phone.", orderNumber, phone };
  return { view, orderNumber, phone };
}

export async function resubmitPaymentAction(_prev: TrackState, form: FormData): Promise<TrackState> {
  const orderNumber = String(form.get("orderNumber") ?? "");
  const phone = String(form.get("phone") ?? "");
  const db = await getDb();
  try {
    await resubmitPayment(db, orderNumber, phone, {
      senderNumber: String(form.get("senderNumber") ?? ""),
      trxId: String(form.get("trxId") ?? ""),
    });
  } catch (e) {
    const view = (await trackOrder(db, orderNumber, phone)) ?? undefined;
    return { view, orderNumber, phone, error: e instanceof CheckoutError ? e.message : "Could not submit the payment." };
  }
  return { view: (await trackOrder(db, orderNumber, phone)) ?? undefined, orderNumber, phone };
}
