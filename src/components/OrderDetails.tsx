import { formatArrival } from "./AvailabilityBadge";
import { formatTaka } from "@/lib/domain/money";
import { METHOD_LABEL, ZONE_LABEL } from "@/lib/domain/types";
import type { OrderView } from "@/server/orders";

const STATUS_TONE: Record<string, string> = {
  DELIVERED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  CANCELLED: "bg-red-500/10 text-red-300 border-red-500/30",
  EXPIRED: "bg-red-500/10 text-red-300 border-red-500/30",
  PAYMENT_REJECTED: "bg-red-500/10 text-red-300 border-red-500/30",
};

export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_TONE[status] ?? "border-brand-500/30 bg-brand-500/10 text-brand-400"}`}>
      {label}
    </span>
  );
}

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });

export function OrderDetails({ order }: { order: OrderView }) {
  const due = Math.max(0, order.total - order.amountPaid);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-gray-400">Order</p>
          <p className="font-display text-2xl font-extrabold text-white">{order.orderNumber}</p>
        </div>
        <StatusPill status={order.status} label={order.statusLabel} />
      </div>

      <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
        {order.items.map((it) => (
          <li key={it.id} className={`flex justify-between gap-4 p-4 text-sm ${it.cancelled ? "opacity-50" : ""}`}>
            <div>
              <p className={`font-semibold text-white ${it.cancelled ? "line-through" : ""}`}>{it.productName}</p>
              <p className="text-gray-400">{it.variantLabel} × {it.qty}</p>
              {it.kind === "PRE_ORDER" && !it.cancelled && (
                <p className="mt-1 text-xs text-brand-400">Pre-order{it.expectedArrival ? ` · arrives ~${formatArrival(it.expectedArrival)}` : " · arrived"}</p>
              )}
              {it.cancelled && <p className="mt-1 text-xs text-red-300">Cancelled – not enough units arrived. Advance will be refunded.</p>}
            </div>
            <p className="font-semibold whitespace-nowrap text-white">{formatTaka(it.unitPrice * it.qty)}</p>
          </li>
        ))}
      </ul>

      <dl className="space-y-1.5 rounded-2xl border border-line bg-panel p-4 text-sm">
        <div className="flex justify-between"><dt className="text-gray-400">Subtotal</dt><dd>{formatTaka(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-gray-400">Delivery ({ZONE_LABEL[order.zone]})</dt><dd>{formatTaka(order.deliveryFee)}</dd></div>
        <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Total</dt><dd>{formatTaka(order.total)}</dd></div>
        <div className="flex justify-between"><dt className="text-gray-400">Paid ({METHOD_LABEL[order.paymentMethod]})</dt><dd>{formatTaka(order.amountPaid)}</dd></div>
        {order.status === "PENDING_VERIFICATION" && order.payNow > 0 && (
          <div className="flex justify-between text-brand-400"><dt>Payment being checked</dt><dd>{formatTaka(order.payNow)}</dd></div>
        )}
        <div className="flex justify-between text-base font-bold text-white"><dt>Due on delivery</dt><dd>{formatTaka(order.status === "PENDING_VERIFICATION" ? order.payOnDelivery : due)}</dd></div>
        {order.refundDue > 0 && <div className="flex justify-between text-emerald-300"><dt>Refund owed to you</dt><dd>{formatTaka(order.refundDue)}</dd></div>}
      </dl>

      {order.courierTracking && (
        <p className="rounded-2xl border border-line bg-panel p-4 text-sm">Courier tracking: <span className="font-mono font-semibold text-white">{order.courierTracking}</span></p>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold text-white">Order history</h2>
        <ol className="space-y-3 border-l border-line pl-4">
          {order.events.map((e, i) => (
            <li key={i} className="relative text-sm">
              <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full bg-brand-500" />
              <p className="font-semibold text-white">{e.label}</p>
              {e.note && <p className="text-gray-400">{e.note}</p>}
              <p className="text-xs text-gray-500">{dt.format(new Date(e.createdAt))}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
