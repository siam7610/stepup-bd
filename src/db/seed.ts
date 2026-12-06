import type { Db } from "./client";
import { batches, categories, products, settings, variants } from "./schema";
import { DEFAULT_SETTINGS } from "@/server/settings";
import type { Availability } from "@/lib/domain/types";

type SeedVariant = { label: string; stock?: number; preorderLimit?: number };
type SeedProduct = {
  name: string; slug: string; category: string; price: number; compareAtPrice?: number;
  availability: Availability; advancePercent?: number; featured?: boolean; description: string;
  variants: SeedVariant[];
};

const sizes = (labels: string[], stock = 0, preorderLimit?: number): SeedVariant[] =>
  labels.map((label) => ({ label, stock, preorderLimit }));
const SHOE = ["Size 39", "Size 40", "Size 41", "Size 42", "Size 43", "Size 44"];
const CLOTH = ["S", "M", "L", "XL"];

const CATEGORIES = [
  { name: "Shoes", slug: "shoes", image: "shoes" },
  { name: "Clothes", slug: "clothes", image: "clothes" },
  { name: "Gadgets", slug: "gadgets", image: "gadgets" },
  { name: "Smartphones", slug: "smartphones", image: "phones" },
  { name: "Computer Parts", slug: "computer-parts", image: "computer-parts" },
];

const PRODUCTS: SeedProduct[] = [
  { name: "AirStride Running Sneakers", slug: "airstride-running-sneakers", category: "shoes", price: 2450,
    compareAtPrice: 2990, availability: "PRE_ORDER", featured: true,
    description: "Lightweight mesh runners with a cushioned foam sole. Breathable for Bangladeshi summers.",
    variants: sizes(SHOE) },
  { name: "UrbanWalk Leather Loafers", slug: "urbanwalk-leather-loafers", category: "shoes", price: 3200,
    availability: "IN_STOCK", featured: true,
    description: "Soft synthetic-leather loafers for office and Eid. Slip-on with a rubber grip sole.",
    variants: sizes(SHOE.slice(1), 3) },
  { name: "Oversized Cotton Drop-Shoulder Tee", slug: "oversized-cotton-tee", category: "clothes", price: 650,
    availability: "IN_STOCK", featured: true,
    description: "Heavyweight 220 GSM cotton tee with a relaxed drop-shoulder fit.",
    variants: sizes(CLOTH, 10) },
  { name: "Windbreaker Track Jacket", slug: "windbreaker-track-jacket", category: "clothes", price: 1850,
    availability: "PRE_ORDER",
    description: "Water-resistant shell with mesh lining. Packs into its own pocket.",
    variants: sizes(CLOTH) },
  { name: "TWS Pro Wireless Earbuds", slug: "tws-pro-wireless-earbuds", category: "gadgets", price: 1490,
    compareAtPrice: 1990, availability: "IN_STOCK", featured: true,
    description: "Bluetooth 5.3 earbuds with noise reduction and 30-hour battery with the case.",
    variants: sizes(["Black", "White"], 8) },
  { name: "Smart Watch S9 Lite", slug: "smart-watch-s9-lite", category: "gadgets", price: 2790,
    availability: "PRE_ORDER",
    description: "1.9\" display, heart-rate and SpO2 tracking, Bluetooth calling, 7-day battery.",
    variants: sizes(["Black", "Silver"]) },
  { name: "20000mAh Fast-Charge Power Bank", slug: "20000mah-power-bank", category: "gadgets", price: 1650,
    availability: "IN_STOCK",
    description: "22.5W fast charging, USB-C in/out, charges a phone four times.",
    variants: sizes(["Standard"], 12) },
  { name: "Nova X5 Smartphone 8/256GB", slug: "nova-x5-smartphone", category: "smartphones", price: 18999,
    availability: "PRE_ORDER", advancePercent: 50, featured: true,
    description: "6.7\" 120Hz AMOLED, 8GB RAM, 256GB storage, 5000mAh battery with 67W charging.",
    variants: sizes(["Midnight Black", "Ocean Blue"], 0, 20) },
  { name: "Tecra A3 Budget Phone 4/64GB", slug: "tecra-a3-budget-phone", category: "smartphones", price: 9499,
    availability: "IN_STOCK",
    description: "6.5\" display, dual SIM, 5000mAh battery. A dependable everyday phone.",
    variants: sizes(["Black"], 4) },
  { name: "RGB Mechanical Keyboard (Blue Switch)", slug: "rgb-mechanical-keyboard", category: "computer-parts",
    price: 2350, availability: "IN_STOCK",
    description: "Full-size 104-key keyboard with clicky blue switches and RGB backlight.",
    variants: sizes(["Standard"], 6) },
  { name: "1TB NVMe M.2 SSD", slug: "1tb-nvme-ssd", category: "computer-parts", price: 6990,
    availability: "PRE_ORDER",
    description: "PCIe Gen3 x4, up to 3500 MB/s read. A big speed upgrade for any PC or laptop.",
    variants: sizes(["1TB"]) },
  { name: "Wireless Silent Mouse", slug: "wireless-silent-mouse", category: "computer-parts", price: 590,
    availability: "IN_STOCK",
    description: "2.4GHz wireless mouse with silent clicks and a 12-month battery.",
    variants: sizes(["Black", "Grey"], 15) },
];

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Adds sample data to an empty database. Does nothing if any category exists. */
export async function seed(db: Db, now = new Date()): Promise<void> {
  const existing = await db.select({ id: categories.id }).from(categories).limit(1);
  if (existing.length > 0) return;

  await db.transaction(async (tx) => {
    await tx.insert(settings).values({ id: 1, data: DEFAULT_SETTINGS }).onConflictDoNothing();
    const cats = await tx
      .insert(categories)
      .values(CATEGORIES.map((c, i) => ({ name: c.name, slug: c.slug, sort: i })))
      .returning();
    const catId = Object.fromEntries(cats.map((c) => [c.slug, c.id]));
    const imageOf = Object.fromEntries(CATEGORIES.map((c) => [c.slug, `/placeholders/${c.image}.svg`]));

    const [batch] = await tx
      .insert(batches)
      .values({
        code: "CN-JAN27",
        name: "January Air Cargo",
        status: "ORDERING",
        expectedArrival: isoDate(new Date(now.getTime() + 21 * 86_400_000)),
        notes: "Guangzhou → Dhaka air cargo, then to Chandpur.",
      })
      .returning();

    for (const p of PRODUCTS) {
      const [row] = await tx
        .insert(products)
        .values({
          name: p.name, slug: p.slug, description: p.description, categoryId: catId[p.category],
          images: [imageOf[p.category]], price: p.price, compareAtPrice: p.compareAtPrice ?? null,
          availability: p.availability, batchId: p.availability === "PRE_ORDER" ? batch.id : null,
          advancePercent: p.advancePercent ?? null, isFeatured: p.featured ?? false,
        })
        .returning({ id: products.id });
      await tx.insert(variants).values(
        p.variants.map((v, i) => ({
          productId: row.id, label: v.label, stock: v.stock ?? 0, preorderLimit: v.preorderLimit ?? null, sort: i,
        })),
      );
    }
  });
}
