import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "@/db/client";
import { seed } from "@/db/seed";
import { products, variants } from "@/db/schema";
import type { CheckoutInput } from "@/server/orders";

export async function seededDb(): Promise<Db> {
  const db = await createTestDb();
  await seed(db, new Date("2026-12-06T00:00:00Z"));
  return db;
}

export async function variantOf(db: Db, slug: string, label?: string) {
  const [p] = await db.select().from(products).where(eq(products.slug, slug));
  const vs = await db.select().from(variants).where(eq(variants.productId, p.id));
  const v = label ? vs.find((x) => x.label === label)! : vs[0];
  return { product: p, variant: v };
}

export async function getVariant(db: Db, id: string) {
  const [v] = await db.select().from(variants).where(eq(variants.id, id));
  return v;
}

let n = 0;
export function checkout(overrides: Partial<CheckoutInput> & Pick<CheckoutInput, "lines">): CheckoutInput {
  n += 1;
  return {
    checkoutId: `chk-${n}-${Math.random().toString(36).slice(2)}`,
    name: "Rahim Uddin",
    phone: "01712345678",
    address: "House 12, Road 3, Kalibari",
    district: "Chandpur",
    zone: "CHANDPUR",
    method: "COD",
    ...overrides,
  };
}

export const trx = () => `TX${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
