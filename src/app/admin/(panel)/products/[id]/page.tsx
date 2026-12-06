import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";
import { getDb } from "@/db/client";
import { getAdminProduct, listBatches } from "@/server/admin";
import { listCategories } from "@/server/catalog";
import { getSettings } from "@/server/settings";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await getDb();
  const [product, categories, batches, settings] = await Promise.all([
    id === "new" ? null : getAdminProduct(db, id), listCategories(db), listBatches(db), getSettings(db),
  ]);
  if (id !== "new" && !product) notFound();
  return (
    <div className="space-y-4">
      <Link href="/admin/products" className="text-sm text-gray-400 hover:text-white">← All products</Link>
      <h1 className="font-display text-2xl font-extrabold text-white">{product ? product.name : "Add product"}</h1>
      <ProductForm
        product={product}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        batches={batches.filter((b) => b.status !== "ARRIVED" || b.id === product?.batchId).map((b) => ({ id: b.id, label: `${b.code} · ${b.name} (ETA ${b.expectedArrival})` }))}
        defaultAdvance={settings.defaultAdvancePercent}
        cloudinary={{ cloud: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "", preset: process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? "" }}
      />
    </div>
  );
}
