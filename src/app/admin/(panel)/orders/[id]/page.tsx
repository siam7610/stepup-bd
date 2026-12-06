import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusPanel } from "@/components/admin/OrderStatusPanel";
import { OrderDetails } from "@/components/OrderDetails";
import { card } from "@/components/ui";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { nextStatuses, ORDER_STATUS_LABEL } from "@/lib/domain/orderStatus";
import { METHOD_LABEL, ZONE_LABEL } from "@/lib/domain/types";
import { getOrderView } from "@/server/orders";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Order" };

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const order = await getOrderView(await getDb(), (await params).id);
  if (!order) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="text-sm text-gray-400 hover:text-white">← All orders</Link>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <OrderDetails order={order} />
        <div className="space-y-4">
          <section className={`${card} space-y-1 p-4 text-sm`}>
            <h2 className="mb-2 font-semibold text-white">Customer</h2>
            <p className="text-white">{order.customerName}</p>
            <p><a href={`tel:${order.phone}`} className="text-brand-400">{order.phone}</a></p>
            <p className="text-gray-300">{order.address}</p>
            <p className="text-gray-300">{order.district} · {ZONE_LABEL[order.zone]}</p>
          </section>
          <OrderStatusPanel
            orderId={order.id}
            current={ORDER_STATUS_LABEL[order.status]}
            options={nextStatuses(order.status).map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))}
            tracking={order.courierTracking ?? ""}
            refundNote={order.refundDue > 0 ? `Refund ${formatTaka(order.refundDue)} to ${order.phone}` : null}
          />
          {order.payments.length > 0 && (
            <section className={`${card} p-4 text-sm`}>
              <h2 className="mb-2 font-semibold text-white">Payments</h2>
              <ul className="space-y-2">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>{METHOD_LABEL[p.method]} · <span className="font-mono">{p.trxId}</span><span className="block text-xs text-gray-500">from {p.senderNumber}{p.rejectReason ? ` · ${p.rejectReason}` : ""}</span></span>
                    <span className={p.status === "VERIFIED" ? "text-emerald-300" : p.status === "REJECTED" ? "text-red-300" : "text-brand-400"}>{formatTaka(p.amount)} · {p.status.toLowerCase().replace("_", " ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
