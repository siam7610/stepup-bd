import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrivalForm, BatchStatusButtons } from "@/components/admin/ArrivalForm";
import { BatchForm } from "@/components/admin/BatchForm";
import { card } from "@/components/ui";
import { getDb } from "@/db/client";
import { getBatch, getBatchArrivalSheet } from "@/server/admin";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Batch" };
const STATUS: Record<string, string> = { ORDERING: "Taking pre-orders", IN_TRANSIT: "In transit from China", ARRIVED: "Arrived" };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await getDb();
  const [batch, rows] = await Promise.all([getBatch(db, id), getBatchArrivalSheet(db, id)]);
  if (!batch) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/batches" className="text-sm text-gray-400 hover:text-white">← All batches</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white">{batch.code} · {batch.name}</h1>
          <p className="text-sm text-gray-400">{STATUS[batch.status]}{batch.arrivedAt ? ` on ${batch.arrivedAt.toISOString().slice(0, 10)}` : ` · ETA ${batch.expectedArrival}`}</p>
        </div>
        <BatchStatusButtons batchId={batch.id} status={batch.status} />
      </div>
      {batch.status !== "ARRIVED" && (
        rows.length ? <ArrivalForm batchId={batch.id} code={batch.code} rows={rows} />
          : <p className={`${card} p-5 text-sm text-gray-400`}>No products in this batch yet. Set a product to &quot;Pre-order&quot; and choose this batch.</p>
      )}
      <section className={`${card} p-5`}>
        <h2 className="mb-4 font-semibold text-white">Batch details</h2>
        <BatchForm batch={batch} />
      </section>
    </div>
  );
}
