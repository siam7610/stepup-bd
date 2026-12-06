import { eq } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { settings } from "@/db/schema";
import type { DeliveryZone } from "@/lib/domain/types";

export interface StoreSettings {
  deliveryFees: Record<DeliveryZone, number>;
  defaultAdvancePercent: number;
  bkashNumber: string;
  nagadNumber: string;
  supportPhone: string;
  address: string;
  facebookUrl?: string;
  instagramUrl?: string;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  deliveryFees: { CHANDPUR: 60, INSIDE_DHAKA: 80, OUTSIDE_DHAKA: 130 },
  defaultAdvancePercent: 30,
  bkashNumber: "01XXXXXXXXX",
  nagadNumber: "01XXXXXXXXX",
  supportPhone: "+880 1629750039",
  address: "Chandpur, Bangladesh",
  facebookUrl: "",
  instagramUrl: "",
};

export async function getSettings(db: Executor): Promise<StoreSettings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return { ...DEFAULT_SETTINGS, ...((row?.data as Partial<StoreSettings>) ?? {}) };
}

export async function updateSettings(db: Executor, s: StoreSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ id: 1, data: s })
    .onConflictDoUpdate({ target: settings.id, set: { data: s, updatedAt: new Date() } });
}
