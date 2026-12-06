import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Executor } from "@/db/client";
import { settings } from "@/db/schema";
import type { DeliveryZone } from "@/lib/domain/types";
import { AdminError } from "./errors";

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

const fee = z.number().int().min(0).max(5000);
export const settingsSchema = z.object({
  deliveryFees: z.object({ CHANDPUR: fee, INSIDE_DHAKA: fee, OUTSIDE_DHAKA: fee }),
  defaultAdvancePercent: z.number().int().min(1).max(100),
  bkashNumber: z.string().trim().min(5).max(20),
  nagadNumber: z.string().trim().min(5).max(20),
  supportPhone: z.string().trim().min(5).max(30),
  address: z.string().trim().min(2).max(200),
  facebookUrl: z.string().trim().max(200).optional(),
  instagramUrl: z.string().trim().max(200).optional(),
});

export async function updateSettings(db: Executor, input: StoreSettings): Promise<void> {
  const r = settingsSchema.safeParse(input);
  if (!r.success) throw new AdminError(`Check ${r.error.issues[0]?.path.join(".")}: ${r.error.issues[0]?.message}`);
  const s = r.data;
  await db
    .insert(settings)
    .values({ id: 1, data: s })
    .onConflictDoUpdate({ target: settings.id, set: { data: s, updatedAt: new Date() } });
}
