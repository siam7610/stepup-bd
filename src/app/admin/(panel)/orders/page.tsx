import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill } from "@/components/OrderDetails";
import { btnGhost, card, input } from "@/components/ui";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { ORDER_STATUS_LABEL } from "@/lib/domain/orderStatus";
import { METHOD_LABEL, type OrderStatus } from "@/lib/domain/types";
import { listOrders } from "@/server/admin";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Orders" };
const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = sp.status && sp.status in ORDER_STATUS_LABEL ? (sp.status as OrderStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listOrders(await getDb(), { status, q: sp.q, page });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-extrabold text-white">Orders <span className="text-base font-normal text-gray-400">({total})</span></h1>
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Order no., phone or name" className={`${input} max-w-xs`} />
        <select name="status" defaultValue={status ?? ""} className={`${input} max-w-xs`}>
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className={btnGhost}>Filter</button>
      </form>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-gray-400 uppercase">
            <tr className="border-b border-line">
              <th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Status</th>
              <th className="p-3">Payment</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Paid</th><th className="p-3">Placed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((o) => (
              <tr key={o.id} className="hover:bg-white/5">
                <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-semibold text-brand-400 hover:underline">{o.orderNumber}</Link></td>
                <td className="p-3">{o.customerName}<span className="block text-xs text-gray-500">{o.phone}</span></td>
                <td className="p-3"><StatusPill status={o.status} label={ORDER_STATUS_LABEL[o.status]} />{o.refundDue > 0 && <span className="mt-1 block text-xs text-emerald-300">Refund {formatTaka(o.refundDue)}</span>}</td>
                <td className="p-3 text-gray-300">{METHOD_LABEL[o.paymentMethod]}</td>
                <td className="p-3 text-right">{formatTaka(o.total)}</td>
                <td className="p-3 text-right">{formatTaka(o.amountPaid)}</td>
                <td className="p-3 whitespace-nowrap text-gray-400">{dt.format(new Date(o.createdAt))}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="p-6 text-center text-gray-400">No orders found.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > 50 && (
        <div className="flex gap-2">
          {page > 1 && <Link className={btnGhost} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { status } : {}), page: String(page - 1) })}`}>← Newer</Link>}
          {page * 50 < total && <Link className={btnGhost} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { status } : {}), page: String(page + 1) })}`}>Older →</Link>}
        </div>
      )}
    </div>
  );
}
