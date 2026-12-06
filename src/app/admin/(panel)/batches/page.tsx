import type { Metadata } from "next";
import Link from "next/link";
import { BatchForm } from "@/components/admin/BatchForm";
import { card } from "@/components/ui";
import { getDb } from "@/db/client";
import { listBatches } from "@/server/admin";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Import batches" };
const STATUS: Record<string, string> = { ORDERING: "Taking pre-orders", IN_TRANSIT: "In transit", ARRIVED: "Arrived" };

export default async function BatchesPage() {
  await requireAdmin();
  const batches = await listBatches(await getDb());
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold text-white">Import batches</h1>
      <ul className={`${card} divide-y divide-line`}>
        {batches.map((b) => (
          <li key={b.id}>
            <Link href={`/admin/batches/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm hover:bg-white/5">
              <span><span className="font-semibold text-white">{b.code}</span> · {b.name}</span>
              <span className="text-gray-400">{STATUS[b.status]} · {b.productCount} products · ETA {b.expectedArrival}</span>
            </Link>
          </li>
        ))}
        {!batches.length && <li className="p-4 text-sm text-gray-400">No batches yet.</li>}
      </ul>
      <section className={`${card} p-5`}>
        <h2 className="mb-4 font-semibold text-white">New batch</h2>
        <BatchForm />
      </section>
    </div>
  );
}
