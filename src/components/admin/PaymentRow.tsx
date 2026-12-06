"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { rejectPaymentAction, verifyPaymentAction } from "@/app/admin/actions";
import { btnDanger, btnPrimary, input } from "@/components/ui";
import { formatTaka } from "@/lib/domain/money";
import { METHOD_LABEL } from "@/lib/domain/types";
import type { PendingPayment } from "@/server/admin";

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });

export function PaymentRow({ p }: { p: PendingPayment }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const mismatch = p.amount !== p.expected;
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm">
          <Link href={`/admin/orders/${p.orderId}`} className="font-semibold text-white hover:text-brand-400">{p.orderNumber}</Link>
          <span className="text-gray-400"> · {p.customerName}</span>
          <p className="mt-1 text-gray-300">
            <span className="font-semibold">{METHOD_LABEL[p.method]}</span> from <span className="font-mono">{p.senderNumber}</span> · TrxID <span className="font-mono font-semibold text-white">{p.trxId}</span>
          </p>
          <p className="text-xs text-gray-500">Submitted {dt.format(new Date(p.createdAt))}{p.expiresAt && <> · auto-cancels {dt.format(new Date(p.expiresAt))}</>}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-xl font-bold text-white">{formatTaka(p.expected)}</p>
          {mismatch && <p className="text-xs text-red-300">Expected {formatTaka(p.expected)}</p>}
        </div>
      </div>
      <p className="text-xs text-gray-400">Check your {METHOD_LABEL[p.method]} merchant app for this TrxID and amount before verifying.</p>
      {msg && <p className="text-sm text-red-300">{msg}</p>}
      {rejecting ? (
        <div className="flex flex-wrap gap-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason shown to the customer" className={`${input} flex-1`} />
          <button disabled={pending} className={btnDanger} onClick={() => start(async () => {
            const r = await rejectPaymentAction(p.paymentId, reason || "We could not find this transaction");
            if (!r.ok) setMsg(r.error);
          })}>Reject payment</button>
          <button className="text-sm text-gray-400" onClick={() => setRejecting(false)}>Cancel</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button disabled={pending} className={btnPrimary} onClick={() => start(async () => {
            const r = await verifyPaymentAction(p.paymentId);
            if (!r.ok) setMsg(r.error);
          })}>{pending ? "Saving…" : "✓ Verify — money received"}</button>
          <button disabled={pending} className={btnDanger} onClick={() => setRejecting(true)}>Not received</button>
        </div>
      )}
    </li>
  );
}
