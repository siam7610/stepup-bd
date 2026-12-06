import type { Metadata } from "next";
import Link from "next/link";
import { AvailabilityBadge } from "@/components/AvailabilityBadge";
import { btnGhost, btnPrimary, card, input } from "@/components/ui";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { listAdminProducts } from "@/server/admin";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q } = await searchParams;
  const rows = await listAdminProducts(await getDb(), q);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold text-white">Products <span className="text-base font-normal text-gray-400">({rows.length})</span></h1>
        <Link href="/admin/products/new" className={btnPrimary}>+ Add product</Link>
      </div>
      <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search by name" className={`${input} max-w-xs`} /><button className={btnGhost}>Search</button></form>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-gray-400 uppercase">
            <tr className="border-b border-line"><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3">Availability</th><th className="p-3 text-right">Price</th><th className="p-3 text-right">Stock</th><th className="p-3 text-right">Pre-ordered</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((p) => (
              <tr key={p.id} className={`hover:bg-white/5 ${p.isActive ? "" : "opacity-50"}`}>
                <td className="p-3">
                  <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image ? <img src={p.image} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="h-10 w-10 rounded-lg bg-line" />}
                    <span className="font-semibold text-white hover:text-brand-400">{p.name}{!p.isActive && " (hidden)"}</span>
                  </Link>
                </td>
                <td className="p-3 text-gray-300">{p.categoryName}</td>
                <td className="p-3"><AvailabilityBadge availability={p.availability} />{p.batchCode && <span className="ml-2 text-xs text-gray-400">{p.batchCode}</span>}</td>
                <td className="p-3 text-right">{formatTaka(p.price)}</td>
                <td className="p-3 text-right">{p.stock}</td>
                <td className="p-3 text-right">{p.reserved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
