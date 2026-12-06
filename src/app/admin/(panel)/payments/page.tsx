import type { Metadata } from "next";
import { PaymentRow } from "@/components/admin/PaymentRow";
import { card } from "@/components/ui";
import { getDb } from "@/db/client";
import { listPendingPayments } from "@/server/admin";
import { expireStaleOrders } from "@/server/orders";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage() {
  await requireAdmin();
  const db = await getDb();
  await expireStaleOrders(db);
  const pending = await listPendingPayments(db);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-extrabold text-white">Payments to verify</h1>
      <p className="text-sm text-gray-400">Open your bKash/Nagad merchant app, find each transaction ID, and confirm the amount matches. Orders not verified within 24 hours cancel themselves.</p>
      {pending.length ? (
        <ul className={`${card} divide-y divide-line`}>{pending.map((p) => <PaymentRow key={p.paymentId} p={p} />)}</ul>
      ) : (
        <p className={`${card} p-5 text-sm text-gray-400`}>No payments waiting.</p>
      )}
    </div>
  );
}
