import type { MetadataRoute } from "next";
import { getDb } from "@/db/client";
import { listCategories, listProducts } from "@/server/catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const db = await getDb();
  const [categories, products] = await Promise.all([listCategories(db), listProducts(db, { limit: 1000 })]);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/shop`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/shop/${c.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...products.items.map((p) => ({ url: `${base}/product/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...["how-preorders-work", "delivery-returns", "faq", "about", "contact"].map((s) => ({ url: `${base}/${s}`, priority: 0.4 })),
  ];
}
