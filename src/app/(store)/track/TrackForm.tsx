"use client";

import { useActionState } from "react";
import { OrderDetails } from "@/components/OrderDetails";
import { btnPrimary, input, label } from "@/components/ui";
import { resubmitPaymentAction, trackOrderAction, type TrackState } from "../actions";

export function TrackForm() {
  const [state, action, pending] = useActionState(trackOrderAction, {} as TrackState);
  const [resubmitState, resubmit, resubmitting] = useActionState(resubmitPaymentAction, {} as TrackState);
  const current = resubmitState.view ?? state.view;

  return (
    <div className="mt-6 space-y-8">
      <form action={action} className="grid gap-3 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="orderNumber" className={label}>Order number</label>
          <input id="orderNumber" name="orderNumber" required defaultValue={state.orderNumber} placeholder="SUB-10001" className={`${input} uppercase`} />
        </div>
        <div>
          <label htmlFor="phone" className={label}>Phone</label>
          <input id="phone" name="phone" required inputMode="tel" defaultValue={state.phone} placeholder="01XXXXXXXXX" className={input} />
        </div>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Looking…" : "Track"}</button>
      </form>
      {state.error && !current && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{state.error}</p>}

      {current && (
        <>
          {current.canResubmit && (
            <form action={resubmit} className="space-y-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-5">
              <h2 className="font-semibold text-white">Your payment couldn&apos;t be verified</h2>
              <p className="text-sm text-gray-300">
                Please send {current.payNow.toLocaleString("en-US")} taka again or check your Transaction ID, then submit it here.
                {current.payments.at(-1)?.rejectReason && <> Reason: {current.payments.at(-1)?.rejectReason}</>}
              </p>
              <input type="hidden" name="orderNumber" value={current.orderNumber} />
              <input type="hidden" name="phone" value={state.phone ?? resubmitState.phone ?? ""} />
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div><label htmlFor="senderNumber" className={label}>Sent from</label><input id="senderNumber" name="senderNumber" required className={input} placeholder="01XXXXXXXXX" /></div>
                <div><label htmlFor="trxId" className={label}>Transaction ID</label><input id="trxId" name="trxId" required className={`${input} font-mono uppercase`} /></div>
                <button type="submit" disabled={resubmitting} className={btnPrimary}>{resubmitting ? "Sending…" : "Submit"}</button>
              </div>
              {resubmitState.error && <p role="alert" className="text-sm text-red-200">{resubmitState.error}</p>}
            </form>
          )}
          <OrderDetails order={current} />
        </>
      )}
    </div>
  );
}
