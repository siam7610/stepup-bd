import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OrderDetails } from "@/components/OrderDetails";
import { btnGhost, btnPrimary } from "@/components/ui";
import { getDb } from "@/db/client";
import { trackOrder } from "@/server/orders";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order placed", robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  const [n, phone] = ((await cookies()).get("sub_last_order")?.value ?? "").split("|");
  if (n !== orderNumber || !phone) redirect("/track");
  const db = await getDb();
  const [order, settings] = await Promise.all([trackOrder(db, orderNumber, phone), getSettings(db)]);
  if (!order) redirect("/track");
  const online = order.paymentMethod !== "COD";

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-8 rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
        <p className="text-3xl">✓</p>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-white">Thank you, {order.customerName.split(" ")[0]}!</h1>
        <p className="mt-2 text-sm text-gray-300">
          {online
            ? "We've received your order. We'll check your payment shortly. Keep your order number to track it."
            : "Your order is confirmed. We'll call you before delivery."}
        </p>
        <p className="mt-3 text-xs text-gray-400">Questions? Call {settings.supportPhone}</p>
      </div>
      <OrderDetails order={order} />
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/track" className={btnGhost}>Track this order later</Link>
        <Link href="/shop" className={btnPrimary}>Continue shopping</Link>
      </div>
    </main>
  );
}
