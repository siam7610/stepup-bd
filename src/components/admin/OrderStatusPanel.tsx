"use client";

import { useState, useTransition } from "react";
import { saveTrackingAction, setOrderStatusAction } from "@/app/admin/actions";
import { btnGhost, btnPrimary, card, input, label } from "@/components/ui";
import type { OrderStatus } from "@/lib/domain/types";

export function OrderStatusPanel({
  orderId, current, options, tracking, refundNote,
}: {
  orderId: string; current: string; options: { value: OrderStatus; label: string }[]; tracking: string; refundNote: string | null;
}) {
  const [pending, start] = useTransition();
  const [to, setTo] = useState<OrderStatus | "">(options.find((o) => o.value !== "CANCELLED")?.value ?? "");
  const [note, setNote] = useState("");
  const [code, setCode] = useState(tracking);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <section className={`${card} space-y-4 p-4`}>
      <h2 className="font-semibold text-white">Update order</h2>
      <p className="text-sm text-gray-400">Now: <span className="font-semibold text-white">{current}</span></p>
      {refundNote && <p className="rounded-lg bg-emerald-500/10 p-2 text-sm text-emerald-300">{refundNote}</p>}
      {options.length > 0 ? (
        <div className="space-y-3">
          <div>
            <label className={label} htmlFor="to">Change to</label>
            <select id="to" value={to} onChange={(e) => setTo(e.target.value as OrderStatus)} className={input}>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {to === "SHIPPED" && (
            <div>
              <label className={label} htmlFor="code">Courier tracking code</label>
              <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Steadfast / Pathao consignment ID" className={input} />
            </div>
          )}
          <div>
            <label className={label} htmlFor="note">Note (customer sees this)</label>
            <input id="note" value={note} onChange={(e) => setNote(e.target.value)} className={input} />
          </div>
          <button
            disabled={pending || !to}
            className={`${to === "CANCELLED" ? btnGhost : btnPrimary} w-full`}
            onClick={() => {
              if (to === "CANCELLED" && !confirm("Cancel this order? Stock goes back on sale and any paid amount is marked for refund.")) return;
              start(async () => {
                const r = await setOrderStatusAction(orderId, to as OrderStatus, note, to === "SHIPPED" ? code : undefined);
                setMsg(r.ok ? { ok: true, text: "Saved" } : { ok: false, text: r.error });
                if (r.ok) setNote("");
              });
            }}
          >{pending ? "Saving…" : "Save status"}</button>
        </div>
      ) : (
        <p className="text-sm text-gray-400">This order is closed.</p>
      )}
      {options.length > 0 && to !== "SHIPPED" && (
        <div className="flex gap-2 border-t border-line pt-3">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Courier tracking code" className={input} aria-label="Courier tracking code" />
          <button disabled={pending} className={btnGhost} onClick={() => start(async () => {
            const r = await saveTrackingAction(orderId, code);
            setMsg(r.ok ? { ok: true, text: "Tracking saved" } : { ok: false, text: r.error });
          })}>Save</button>
        </div>
      )}
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
    </section>
  );
}
