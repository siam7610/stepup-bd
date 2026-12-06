"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveProductAction } from "@/app/admin/actions";
import { btnDanger, btnGhost, btnPrimary, card, input, label } from "@/components/ui";
import type { Availability } from "@/lib/domain/types";

type V = { id?: string; label: string; priceOverride: string; stock: string; preorderLimit: string };
type P = {
  id: string; name: string; slug: string; description: string; categoryId: string; images: string[]; price: number;
  compareAtPrice: number | null; availability: Availability; batchId: string | null; advancePercent: number | null;
  isActive: boolean; isFeatured: boolean;
  variants: { id: string; label: string; priceOverride: number | null; stock: number; preorderLimit: number | null; preorderReserved: number }[];
};

const num = (s: string) => (s.trim() === "" ? null : Number(s));

export function ProductForm({
  product, categories, batches, defaultAdvance, cloudinary,
}: {
  product: P | null; categories: { id: string; name: string }[]; batches: { id: string; label: string }[];
  defaultAdvance: number; cloudinary: { cloud: string; preset: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? "");
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [newImage, setNewImage] = useState("");
  const [price, setPrice] = useState(String(product?.price ?? ""));
  const [compareAt, setCompareAt] = useState(product?.compareAtPrice != null ? String(product.compareAtPrice) : "");
  const [availability, setAvailability] = useState<Availability>(product?.availability ?? "IN_STOCK");
  const [batchId, setBatchId] = useState(product?.batchId ?? batches[0]?.id ?? "");
  const [advance, setAdvance] = useState(product?.advancePercent != null ? String(product.advancePercent) : "");
  const [isActive, setActive] = useState(product?.isActive ?? true);
  const [isFeatured, setFeatured] = useState(product?.isFeatured ?? false);
  const [variants, setVariants] = useState<V[]>(
    product?.variants.map((v) => ({
      id: v.id, label: v.label, priceOverride: v.priceOverride?.toString() ?? "", stock: String(v.stock), preorderLimit: v.preorderLimit?.toString() ?? "",
    })) ?? [{ label: "Standard", priceOverride: "", stock: "0", preorderLimit: "" }],
  );
  const [uploading, setUploading] = useState(false);
  const reserved = Object.fromEntries(product?.variants.map((v) => [v.id, v.preorderReserved]) ?? []);
  const setV = (i: number, patch: Partial<V>) => setVariants(variants.map((v, n) => (n === i ? { ...v, ...patch } : v)));

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", cloudinary.preset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloud}/image/upload`, { method: "POST", body: fd });
      const json = await res.json();
      if (json.secure_url) setImages((imgs) => [...imgs, json.secure_url]);
      else setError("Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  function save() {
    setError(null);
    setSaved(false);
    start(async () => {
      const r = await saveProductAction({
        id: product?.id, name, description, categoryId, images, price: Number(price), compareAtPrice: num(compareAt),
        availability, batchId: availability === "PRE_ORDER" ? batchId : null, advancePercent: num(advance),
        isActive, isFeatured,
        variants: variants.map((v) => ({
          id: v.id, label: v.label, priceOverride: num(v.priceOverride), stock: Number(v.stock || 0), preorderLimit: num(v.preorderLimit),
        })),
      });
      if (!r.ok) { setError(r.error); return; }
      setSaved(true);
      if (!product && r.data) router.replace(`/admin/products/${r.data}`);
      else router.refresh();
    });
  }

  return (
    <form action={save} className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <section className={`${card} space-y-4 p-5`}>
          <div><label className={label} htmlFor="name">Name</label><input id="name" required value={name} onChange={(e) => setName(e.target.value)} className={input} /></div>
          <div><label className={label} htmlFor="desc">Description</label><textarea id="desc" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className={input} /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className={label} htmlFor="price">Price (৳)</label><input id="price" required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} className={input} /></div>
            <div><label className={label} htmlFor="cmp">Was price (৳, optional)</label><input id="cmp" inputMode="numeric" value={compareAt} onChange={(e) => setCompareAt(e.target.value.replace(/\D/g, ""))} className={input} /></div>
            <div><label className={label} htmlFor="cat">Category</label><select id="cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={input}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
        </section>

        <section className={`${card} space-y-3 p-5`}>
          <h2 className="font-semibold text-white">Images</h2>
          <div className="flex flex-wrap gap-3">
            {images.map((src, i) => (
              <div key={src + i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-24 w-24 rounded-xl border border-line object-cover" />
                <button type="button" onClick={() => setImages(images.filter((_, n) => n !== i))} className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-red-500 text-xs text-white" aria-label="Remove image">×</button>
                {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px]">Main</span>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={newImage} onChange={(e) => setNewImage(e.target.value)} placeholder="Paste image URL (https://…)" className={`${input} flex-1`} />
            <button type="button" className={btnGhost} onClick={() => { if (newImage.trim()) { setImages([...images, newImage.trim()]); setNewImage(""); } }}>Add URL</button>
            {cloudinary.cloud && cloudinary.preset && (
              <label className={`${btnGhost} cursor-pointer`}>
                {uploading ? "Uploading…" : "Upload photo"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              </label>
            )}
          </div>
        </section>

        <section className={`${card} space-y-3 p-5`}>
          <h2 className="font-semibold text-white">Options (sizes, colours…)</h2>
          <p className="text-xs text-gray-400">Use one option called &quot;Standard&quot; if the product has no sizes or colours.</p>
          <div className="space-y-2">
            {variants.map((v, i) => (
              <div key={v.id ?? `new-${i}`} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
                <div><label className={label}>Label</label><input required value={v.label} onChange={(e) => setV(i, { label: e.target.value })} className={input} /></div>
                <div><label className={label}>Stock</label><input inputMode="numeric" value={v.stock} onChange={(e) => setV(i, { stock: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                <div><label className={label}>Own price</label><input inputMode="numeric" placeholder="same" value={v.priceOverride} onChange={(e) => setV(i, { priceOverride: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                <div><label className={label}>Pre-order limit</label><input inputMode="numeric" placeholder="none" value={v.preorderLimit} onChange={(e) => setV(i, { preorderLimit: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                <button type="button" onClick={() => setVariants(variants.filter((_, n) => n !== i))} disabled={variants.length === 1} className={`${btnDanger} px-3`} aria-label="Remove option">×</button>
                {v.id && reserved[v.id] > 0 && <p className="col-span-full text-xs text-brand-400">{reserved[v.id]} pre-ordered so far</p>}
              </div>
            ))}
          </div>
          <button type="button" className={btnGhost} onClick={() => setVariants([...variants, { label: "", priceOverride: "", stock: "0", preorderLimit: "" }])}>+ Add option</button>
        </section>
      </div>

      <aside className="space-y-4">
        <section className={`${card} space-y-4 p-5`}>
          <div>
            <label className={label} htmlFor="avail">Availability</label>
            <select id="avail" value={availability} onChange={(e) => setAvailability(e.target.value as Availability)} className={input}>
              <option value="IN_STOCK">In stock</option>
              <option value="PRE_ORDER">Pre-order</option>
              <option value="OUT_OF_STOCK">Out of stock</option>
            </select>
          </div>
          {availability === "PRE_ORDER" && (
            <>
              <div>
                <label className={label} htmlFor="batch">Import batch</label>
                {batches.length ? (
                  <select id="batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} className={input}>{batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select>
                ) : (
                  <p className="text-sm text-red-300">Create an import batch first. <Link href="/admin/batches" className="underline">Batches</Link></p>
                )}
              </div>
              <div>
                <label className={label} htmlFor="adv">Advance %</label>
                <input id="adv" inputMode="numeric" placeholder={`${defaultAdvance} (default)`} value={advance} onChange={(e) => setAdvance(e.target.value.replace(/\D/g, ""))} className={input} />
              </div>
            </>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(e) => setActive(e.target.checked)} className="accent-amber-500" /> Show in shop</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isFeatured} onChange={(e) => setFeatured(e.target.checked)} className="accent-amber-500" /> Feature on home page</label>
        </section>
        {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {saved && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">Saved ✓</p>}
        <button type="submit" disabled={pending} className={`${btnPrimary} w-full py-3`}>{pending ? "Saving…" : "Save product"}</button>
        {product && <Link href={`/product/${product.slug}`} target="_blank" className="block text-center text-sm text-gray-400 hover:text-white">View in shop ↗</Link>}
      </aside>
    </form>
  );
}
