import Link from "next/link";
import { PaymentRow } from "@/components/admin/PaymentRow";
import { card } from "@/components/ui";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { dashboardStats, listBatches, listPendingPayments } from "@/server/admin";
import { expireStaleOrders } from "@/server/orders";
import { requireAdmin } from "@/server/auth";

export default async function AdminDashboard() {
  await requireAdmin();
  const db = await getDb();
  await expireStaleOrders(db);
  const [stats, pending, batches] = await Promise.all([dashboardStats(db), listPendingPayments(db), listBatches(db)]);
  const open = batches.filter((b) => b.status !== "ARRIVED");
  const tiles = [
    { label: "Payments to verify", value: String(stats.pendingPayments), href: "/admin/payments", hot: stats.pendingPayments > 0 },
    { label: "Orders today", value: String(stats.ordersToday), href: "/admin/orders" },
    { label: "Sales this month", value: formatTaka(stats.revenueThisMonth), href: "/admin/orders" },
    { label: "Open batches", value: String(stats.openBatches), href: "/admin/batches" },
  ];
  return (
    <div className="space-y-8">
      <h1 className="font-display text-2xl font-extrabold text-white">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className={`${card} p-4 hover:border-brand-500/40 ${t.hot ? "border-brand-500/50" : ""}`}>
            <p className="text-xs text-gray-400">{t.label}</p>
            <p className={`mt-1 font-display text-2xl font-bold ${t.hot ? "text-brand-400" : "text-white"}`}>{t.value}</p>
          </Link>
        ))}
      </div>
      <section>
        <h2 className="mb-3 font-semibold text-white">Payments to verify</h2>
        {pending.length ? (
          <ul className={`${card} divide-y divide-line`}>{pending.map((p) => <PaymentRow key={p.paymentId} p={p} />)}</ul>
        ) : (
          <p className={`${card} p-5 text-sm text-gray-400`}>Nothing waiting. 🎉</p>
        )}
      </section>
      {open.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-white">Open import batches</h2>
          <ul className={`${card} divide-y divide-line`}>
            {open.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/batches/${b.id}`} className="flex items-center justify-between p-4 text-sm hover:bg-white/5">
                  <span><span className="font-semibold text-white">{b.code}</span> · {b.name}</span>
                  <span className="text-gray-400">{b.productCount} products · ETA {b.expectedArrival}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
