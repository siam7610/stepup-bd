import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { getDb } from "@/db/client";
import { getSettings } from "@/server/settings";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await getSettings(await getDb());
  return (
    <div className="max-w-4xl space-y-4">
      <h1 className="font-display text-2xl font-extrabold text-white">Settings</h1>
      <SettingsForm settings={settings} />
    </div>
  );
}
