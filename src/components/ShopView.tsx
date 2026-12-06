import Link from "next/link";
import { getDb } from "@/db/client";
import type { Availability } from "@/lib/domain/types";
import { listCategories, listProducts, PAGE_SIZE, type ProductFilter } from "@/server/catalog";
import { ProductGrid } from "./ProductCard";
import { btnPrimary, input } from "./ui";

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const intOrUndef = (v: string) => (/^\d+$/.test(v) ? Number(v) : undefined);

export async function ShopView({ category, searchParams }: { category?: string; searchParams: Search }) {
  const db = await getDb();
  const availability = one(searchParams.availability);
  const sort = one(searchParams.sort);
  const filter: ProductFilter = {
    category,
    q: one(searchParams.q) || undefined,
    availability: (["IN_STOCK", "PRE_ORDER", "OUT_OF_STOCK"] as const).includes(availability as Availability)
      ? (availability as Availability) : undefined,
    minPrice: intOrUndef(one(searchParams.min)),
    maxPrice: intOrUndef(one(searchParams.max)),
    sort: (["newest", "price_asc", "price_desc"] as const).includes(sort as "newest") ? (sort as ProductFilter["sort"]) : undefined,
    page: intOrUndef(one(searchParams.page)) ?? 1,
  };
  const [{ items, total }, categories] = await Promise.all([listProducts(db, filter), listCategories(db)]);
  const current = categories.find((c) => c.slug === category);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const action = category ? `/shop/${category}` : "/shop";

  const pageHref = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (one(v) && k !== "page") sp.set(k, one(v));
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${action}?${qs}` : action;
  };

  const title = filter.q
    ? `Results for “${filter.q}”`
    : current?.name ?? (filter.availability === "PRE_ORDER" ? "Pre-orders" : filter.availability === "IN_STOCK" ? "Ready to ship" : "All products");

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <nav className="mb-2 text-xs text-gray-500"><Link href="/" className="hover:text-white">Home</Link> / <Link href="/shop" className="hover:text-white">Shop</Link>{current && <> / {current.name}</>}</nav>
      <h1 className="font-display text-3xl font-extrabold text-white">{title}</h1>
      <p className="mt-1 text-sm text-gray-400">{total} {total === 1 ? "product" : "products"}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside>
          <form action={action} className="space-y-5 rounded-2xl border border-line bg-panel p-4 lg:sticky lg:top-36">
            {filter.q && <input type="hidden" name="q" value={filter.q} />}
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-gray-400 uppercase">Category</p>
              <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                <Link href="/shop" className={`rounded-lg px-2.5 py-1.5 text-sm ${!category ? "bg-brand-500/15 text-brand-400" : "text-gray-300 hover:bg-white/5"}`}>All</Link>
                {categories.map((c) => (
                  <Link key={c.id} href={`/shop/${c.slug}`} className={`rounded-lg px-2.5 py-1.5 text-sm ${c.slug === category ? "bg-brand-500/15 text-brand-400" : "text-gray-300 hover:bg-white/5"}`}>{c.name}</Link>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="availability" className="mb-2 block text-xs font-semibold tracking-wide text-gray-400 uppercase">Availability</label>
              <select id="availability" name="availability" defaultValue={filter.availability ?? ""} className={input}>
                <option value="">Any</option>
                <option value="IN_STOCK">In stock</option>
                <option value="PRE_ORDER">Pre-order</option>
              </select>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-gray-400 uppercase">Price (৳)</p>
              <div className="flex gap-2">
                <input name="min" inputMode="numeric" placeholder="Min" defaultValue={filter.minPrice ?? ""} className={input} aria-label="Minimum price" />
                <input name="max" inputMode="numeric" placeholder="Max" defaultValue={filter.maxPrice ?? ""} className={input} aria-label="Maximum price" />
              </div>
            </div>
            <div>
              <label htmlFor="sort" className="mb-2 block text-xs font-semibold tracking-wide text-gray-400 uppercase">Sort</label>
              <select id="sort" name="sort" defaultValue={filter.sort ?? ""} className={input}>
                <option value="">Featured</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="newest">Newest</option>
              </select>
            </div>
            <button type="submit" className={`${btnPrimary} w-full`}>Apply</button>
          </form>
        </aside>

        <section>
          {items.length ? (
            <ProductGrid items={items} />
          ) : (
            <div className="rounded-2xl border border-dashed border-line p-12 text-center">
              <p className="font-semibold text-white">No products match.</p>
              <p className="mt-1 text-sm text-gray-400">Try another search or <Link href="/shop" className="text-brand-400">see everything</Link>.</p>
            </div>
          )}
          {pages > 1 && (
            <nav className="mt-8 flex justify-center gap-2" aria-label="Pages">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <Link key={p} href={pageHref(p)} aria-current={p === filter.page ? "page" : undefined}
                  className={`grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm ${p === filter.page ? "border-brand-500 bg-brand-500 font-bold text-slate-950" : "border-line text-gray-300 hover:border-brand-500/50"}`}>{p}</Link>
              ))}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
