import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, type SQL } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { batches, categories, products, variants } from "@/db/schema";
import type { Availability, BatchStatus } from "@/lib/domain/types";
import { getSettings } from "./settings";

export const PAGE_SIZE = 24;

export interface ProductFilter {
  category?: string;
  availability?: Availability;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price_asc" | "price_desc";
  page?: number;
  featured?: boolean;
  limit?: number;
}
export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  image: string;
  availability: Availability;
  categorySlug: string;
  expectedArrival: string | null;
  effectiveAdvancePercent: number;
}
export interface VariantView {
  id: string;
  label: string;
  price: number;
  stock: number;
  preorderRemaining: number | null;
  available: boolean;
}
export interface Batch {
  id: string;
  code: string;
  name: string;
  status: BatchStatus;
  expectedArrival: string;
}
export interface ProductDetail extends ProductCard {
  description: string;
  images: string[];
  category: { name: string; slug: string };
  batch: Batch | null;
  variants: VariantView[];
}
export interface Category {
  id: string;
  name: string;
  slug: string;
}

const FALLBACK_IMAGE = "/placeholders/gadgets.svg";

function escapeLike(q: string) {
  return q.replace(/[\%_]/g, (c) => `\${c}`);
}

export async function listProducts(db: Executor, f: ProductFilter): Promise<{ items: ProductCard[]; total: number }> {
  const conds: SQL[] = [eq(products.isActive, true)];
  if (f.category) conds.push(eq(categories.slug, f.category));
  if (f.availability) conds.push(eq(products.availability, f.availability));
  if (f.q?.trim()) conds.push(ilike(products.name, `%${escapeLike(f.q.trim())}%`));
  if (f.minPrice != null) conds.push(gte(products.price, f.minPrice));
  if (f.maxPrice != null) conds.push(lte(products.price, f.maxPrice));
  if (f.featured) conds.push(eq(products.isFeatured, true));
  const where = and(...conds);

  const order =
    f.sort === "price_asc" ? [asc(products.price)]
    : f.sort === "price_desc" ? [desc(products.price)]
    : [desc(products.isFeatured), desc(products.createdAt), asc(products.name)];
  const limit = f.limit ?? PAGE_SIZE;
  const page = Math.max(1, f.page ?? 1);

  const [rows, [{ n }], s] = await Promise.all([
    db
      .select({ p: products, categorySlug: categories.slug, expectedArrival: batches.expectedArrival })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(batches, eq(products.batchId, batches.id))
      .where(where)
      .orderBy(...order)
      .limit(limit)
      .offset((page - 1) * limit),
    db
      .select({ n: count() })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(where),
    getSettings(db),
  ]);

  return {
    total: n,
    items: rows.map(({ p, categorySlug, expectedArrival }) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      image: p.images[0] ?? FALLBACK_IMAGE,
      availability: p.availability,
      categorySlug,
      expectedArrival: p.availability === "PRE_ORDER" ? expectedArrival : null,
      effectiveAdvancePercent: p.advancePercent ?? s.defaultAdvancePercent,
    })),
  };
}

export async function getProductBySlug(db: Executor, slug: string): Promise<ProductDetail | null> {
  const [row] = await db
    .select({ p: products, c: categories, b: batches })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(batches, eq(products.batchId, batches.id))
    .where(and(eq(products.slug, slug), eq(products.isActive, true)));
  if (!row) return null;
  const { p, c, b } = row;
  const [vs, s] = await Promise.all([
    db.select().from(variants).where(eq(variants.productId, p.id)).orderBy(asc(variants.sort)),
    getSettings(db),
  ]);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    image: p.images[0] ?? FALLBACK_IMAGE,
    images: p.images.length ? p.images : [FALLBACK_IMAGE],
    availability: p.availability,
    categorySlug: c.slug,
    category: { name: c.name, slug: c.slug },
    description: p.description,
    expectedArrival: p.availability === "PRE_ORDER" && b ? b.expectedArrival : null,
    effectiveAdvancePercent: p.advancePercent ?? s.defaultAdvancePercent,
    batch: b ? { id: b.id, code: b.code, name: b.name, status: b.status, expectedArrival: b.expectedArrival } : null,
    variants: vs.map((v) => {
      const preorderRemaining = v.preorderLimit == null ? null : Math.max(0, v.preorderLimit - v.preorderReserved);
      const available =
        p.availability === "IN_STOCK" ? v.stock > 0
        : p.availability === "PRE_ORDER" ? preorderRemaining == null || preorderRemaining > 0
        : false;
      return { id: v.id, label: v.label, price: v.priceOverride ?? p.price, stock: v.stock, preorderRemaining, available };
    }),
  };
}

export async function listCategories(db: Executor): Promise<Category[]> {
  return db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .orderBy(asc(categories.sort), asc(categories.name));
}

/** The open batch arriving soonest. */
export async function getActiveBatch(db: Executor): Promise<Batch | null> {
  const [b] = await db
    .select()
    .from(batches)
    .where(ne(batches.status, "ARRIVED"))
    .orderBy(asc(batches.expectedArrival))
    .limit(1);
  return b ? { id: b.id, code: b.code, name: b.name, status: b.status, expectedArrival: b.expectedArrival } : null;
}

export interface CartVariantInfo {
  slug: string;
  name: string;
  variantLabel: string;
  image: string;
  unitPrice: number;
  kind: "IN_STOCK" | "PRE_ORDER";
  advancePercent: number;
  available: boolean;
}

/** Current price/availability for cart lines; null when the variant no longer exists. */
export async function getCartVariants(db: Executor, ids: string[]): Promise<Record<string, CartVariantInfo | null>> {
  const out: Record<string, CartVariantInfo | null> = Object.fromEntries(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const [rows, s] = await Promise.all([
    db
      .select({ v: variants, p: products })
      .from(variants)
      .innerJoin(products, eq(variants.productId, products.id))
      .where(inArray(variants.id, ids)),
    getSettings(db),
  ]);
  for (const { v, p } of rows) {
    const remaining = v.preorderLimit == null ? null : v.preorderLimit - v.preorderReserved;
    out[v.id] = {
      slug: p.slug,
      name: p.name,
      variantLabel: v.label,
      image: p.images[0] ?? FALLBACK_IMAGE,
      unitPrice: v.priceOverride ?? p.price,
      kind: p.availability === "PRE_ORDER" ? "PRE_ORDER" : "IN_STOCK",
      advancePercent: p.advancePercent ?? s.defaultAdvancePercent,
      available:
        p.isActive &&
        (p.availability === "IN_STOCK" ? v.stock > 0 : p.availability === "PRE_ORDER" ? remaining == null || remaining > 0 : false),
    };
  }
  return out;
}
