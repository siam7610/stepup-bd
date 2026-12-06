"use client";

import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { btnPrimary, card, input, label } from "@/components/ui";
import { DELIVERY_ZONES, ZONE_LABEL } from "@/lib/domain/types";
import type { StoreSettings } from "@/server/settings";

export function SettingsForm({ settings }: { settings: StoreSettings }) {
  const [s, setS] = useState(settings);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const text = (k: keyof StoreSettings) => ({
    value: String(s[k] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value }),
    className: input,
  });
  return (
    <form className="space-y-6" action={() => start(async () => {
      const r = await saveSettingsAction(s);
      setMsg(r.ok ? { ok: true, text: "Settings saved ✓" } : { ok: false, text: r.error });
    })}>
      <section className={`${card} space-y-4 p-5`}>
        <h2 className="font-semibold text-white">Payments</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className={label} htmlFor="bkash">bKash merchant number</label><input id="bkash" {...text("bkashNumber")} /></div>
          <div><label className={label} htmlFor="nagad">Nagad merchant number</label><input id="nagad" {...text("nagadNumber")} /></div>
          <div><label className={label} htmlFor="adv">Default pre-order advance %</label>
            <input id="adv" inputMode="numeric" value={s.defaultAdvancePercent} onChange={(e) => setS({ ...s, defaultAdvancePercent: Number(e.target.value.replace(/\D/g, "") || 0) })} className={input} /></div>
        </div>
      </section>
      <section className={`${card} space-y-4 p-5`}>
        <h2 className="font-semibold text-white">Delivery fees (৳)</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {DELIVERY_ZONES.map((z) => (
            <div key={z}><label className={label} htmlFor={z}>{ZONE_LABEL[z]}</label>
              <input id={z} inputMode="numeric" value={s.deliveryFees[z]} onChange={(e) => setS({ ...s, deliveryFees: { ...s.deliveryFees, [z]: Number(e.target.value.replace(/\D/g, "") || 0) } })} className={input} /></div>
          ))}
        </div>
      </section>
      <section className={`${card} space-y-4 p-5`}>
        <h2 className="font-semibold text-white">Shop contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="phone">Support phone</label><input id="phone" {...text("supportPhone")} /></div>
          <div><label className={label} htmlFor="addr">Address</label><input id="addr" {...text("address")} /></div>
          <div><label className={label} htmlFor="fb">Facebook page URL</label><input id="fb" {...text("facebookUrl")} /></div>
          <div><label className={label} htmlFor="ig">Instagram URL</label><input id="ig" {...text("instagramUrl")} /></div>
        </div>
      </section>
      <div className="flex items-center gap-3">
        <button disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save settings"}</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
