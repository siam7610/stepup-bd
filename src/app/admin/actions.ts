"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import type { OrderStatus } from "@/lib/domain/types";
import {
  AdminError, receiveBatch, rejectPayment, setBatchStatus, setCourierTracking, setOrderStatus, upsertBatch,
  upsertCategory, upsertProduct, verifyPayment,
  type ArrivalReport, type BatchInput, type CategoryInput, type ProductInput,
} from "@/server/admin";
import { logout, requireAdmin } from "@/server/auth";
import { updateSettings, type StoreSettings } from "@/server/settings";

type Result<T = void> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, paths: string[]): Promise<Result<T>> {
  try {
    const data = await fn();
    for (const p of paths) revalidatePath(p, "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof AdminError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function verifyPaymentAction(paymentId: string): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => verifyPayment(db, paymentId), ["/admin"]);
}

export async function rejectPaymentAction(paymentId: string, reason: string): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => rejectPayment(db, paymentId, String(reason ?? "").slice(0, 300)), ["/admin"]);
}

export async function setOrderStatusAction(orderId: string, status: OrderStatus, note?: string, tracking?: string): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => setOrderStatus(db, orderId, status, note, tracking), ["/admin"]);
}

export async function saveTrackingAction(orderId: string, code: string): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => setCourierTracking(db, orderId, String(code ?? "").slice(0, 60)), ["/admin"]);
}

export async function saveProductAction(input: ProductInput): Promise<Result<string>> {
  await requireAdmin();
  const db = await getDb();
  return run(() => upsertProduct(db, input), ["/"]);
}

export async function saveCategoryAction(input: CategoryInput): Promise<Result<string>> {
  await requireAdmin();
  const db = await getDb();
  return run(() => upsertCategory(db, input), ["/"]);
}

export async function saveBatchAction(input: BatchInput): Promise<Result<string>> {
  await requireAdmin();
  const db = await getDb();
  return run(() => upsertBatch(db, input), ["/"]);
}

export async function setBatchStatusAction(batchId: string, status: "ORDERING" | "IN_TRANSIT"): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => setBatchStatus(db, batchId, status), ["/"]);
}

export async function receiveBatchAction(batchId: string, received: Record<string, number>): Promise<Result<ArrivalReport>> {
  await requireAdmin();
  const db = await getDb();
  return run(() => receiveBatch(db, batchId, received), ["/"]);
}

export async function saveSettingsAction(s: StoreSettings): Promise<Result> {
  await requireAdmin();
  const db = await getDb();
  return run(() => updateSettings(db, s), ["/"]);
}

export async function logoutAction(): Promise<void> {
  await requireAdmin();
  await logout();
  redirect("/admin/login");
}
