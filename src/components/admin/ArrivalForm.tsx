"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { receiveBatchAction, setBatchStatusAction } from "@/app/admin/actions";
import { btnGhost, btnPrimary, card, input } from "@/components/ui";
import { formatTaka } from "@/lib/domain/money";
import type { ArrivalReport, ArrivalSheetRow } from "@/server/admin";

export function BatchStatusButtons({ batchId, status }: { batchId: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (status === "ARRIVED") return null;
  const next = status === "ORDERING" ? "IN_TRANSIT" : "ORDERING";
  return (
    <button disabled={pending} className={btnGhost} onClick={() => start(async () => { await setBatchStatusAction(batchId, next); router.refresh(); })}>
      {next === "IN_TRANSIT" ? "Mark as shipped from China (in transit)" : "Move back to ordering"}
    </button>
  );
}

export function ArrivalForm({ batchId, code, rows }: { batchId: string; code: string; rows: ArrivalSheetRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(rows.map((r) => [r.variantId, String(r.preordered)])));
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ArrivalReport | null>(null);

  if (report) {
    const toSend = report.refunds.filter((r) => r.verified);
    const toCheck = report.refunds.filter((r) => !r.verified);
    return (
      <div className={`${card} space-y-4 p-5`}>
        <h2 className="font-semibold text-emerald-300">Batch {code} marked as arrived ✓</h2>
        <p className="text-sm text-gray-300">{report.arrivedOrders.length} orders are ready to ship. Leftover units are now on sale as in-stock.</p>
        {toSend.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-white">Refunds to send ({toSend.length})</h3>
            <ul className="divide-y divide-line rounded-xl border border-line text-sm">
              {toSend.map((r) => (
                <li key={r.orderNumber} className="flex justify-between gap-3 p-3">
                  <span><b>{r.orderNumber}</b> · {r.phone}<span className="block text-xs text-gray-400">{r.items.join(", ")}</span></span>
                  <span className="font-semibold text-emerald-300">{formatTaka(r.amount)}</span>
                </li>
              ))}
            </ul>
            <button className={`${btnGhost} mt-3`} onClick={() => navigator.clipboard.writeText(toSend.map((r) => `${r.orderNumber}\t${r.phone}\t${r.amount}`).join("\n"))}>Copy refund list</button>
          </div>
        ) : (
          <p className="text-sm text-gray-300">{report.refunds.length ? "No verified advances to refund." : "Every pre-order was filled. No refunds needed."}</p>
        )}
        {toCheck.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-white">Cancelled, advance not verified ({toCheck.length})</h3>
            <p className="mb-2 text-xs text-gray-400">These customers' advances were never verified, so nothing is recorded as owed. If one of them did pay, refund that amount after checking the payment.</p>
            <ul className="divide-y divide-line rounded-xl border border-line text-sm">
              {toCheck.map((r) => (
                <li key={r.orderNumber} className="flex justify-between gap-3 p-3">
                  <span><b>{r.orderNumber}</b> · {r.phone}<span className="block text-xs text-gray-400">{r.items.join(", ")}</span></span>
                  <span className="text-gray-400">up to {formatTaka(r.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`${card} space-y-4 p-5`}>
      <div>
        <h2 className="font-semibold text-white">Receive shipment</h2>
        <p className="text-sm text-gray-400">Count what actually arrived for each option. Pre-orders are filled first come, first served; anything extra goes on sale. Unfilled pre-orders are cancelled and listed for refund.</p>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-gray-400 uppercase"><tr><th className="py-2">Product / option</th><th className="py-2 text-right">Pre-ordered</th><th className="py-2 text-right">Arrived</th></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const n = Number(qty[r.variantId] || 0);
            return (
              <tr key={r.variantId}>
                <td className="py-2">{r.productName} <span className="text-gray-400">· {r.label}</span></td>
                <td className="py-2 text-right">{r.preordered}</td>
                <td className="py-2 text-right">
                  <input inputMode="numeric" value={qty[r.variantId]} aria-label={`Arrived for ${r.productName} ${r.label}`}
                    onChange={(e) => setQty({ ...qty, [r.variantId]: e.target.value.replace(/\D/g, "") })}
                    className={`${input} ml-auto w-20 text-right ${n < r.preordered ? "border-red-500/60" : ""}`} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button
        disabled={pending || !rows.length}
        className={btnPrimary}
        onClick={() => {
          const short = rows.filter((r) => Number(qty[r.variantId] || 0) < r.preordered).length;
          if (!confirm(short ? `${short} option(s) arrived short. Some pre-orders will be cancelled and refunded. Continue?` : `Mark ${code} as arrived?`)) return;
          start(async () => {
            const r = await receiveBatchAction(batchId, Object.fromEntries(Object.entries(qty).map(([k, v]) => [k, Number(v || 0)])));
            if (!r.ok) { setError(r.error); return; }
            setReport(r.data ?? { refunds: [], arrivedOrders: [] });
            router.refresh();
          });
        }}
      >{pending ? "Saving…" : "Mark batch as arrived"}</button>
    </div>
  );
}
