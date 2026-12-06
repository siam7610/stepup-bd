import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { getSettings } from "@/server/settings";
import { CheckoutForm } from "./CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const s = await getSettings(await getDb());
  return (
    <CheckoutForm
      fees={s.deliveryFees}
      bkashNumber={s.bkashNumber}
      nagadNumber={s.nagadNumber}
      checkoutId={crypto.randomUUID()}
    />
  );
}
