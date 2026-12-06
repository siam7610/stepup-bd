"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveBatchAction } from "@/app/admin/actions";
import { btnPrimary, input, label } from "@/components/ui";

export function BatchForm({ batch }: { batch?: { id: string; code: string; name: string; expectedArrival: string; notes: string | null } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      action={(fd) => start(async () => {
        const r = await saveBatchAction({
          id: batch?.id,
          code: String(fd.get("code")),
          name: String(fd.get("name")),
          expectedArrival: String(fd.get("expectedArrival")),
          notes: String(fd.get("notes") ?? ""),
        });
        if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
        setMsg({ ok: true, text: "Saved" });
        if (!batch && r.data) router.push(`/admin/batches/${r.data}`);
        else router.refresh();
      })}
    >
      <div><label className={label} htmlFor="code">Batch code</label><input id="code" name="code" required defaultValue={batch?.code} placeholder="CN-FEB27" className={`${input} uppercase`} /></div>
      <div><label className={label} htmlFor="bname">Name</label><input id="bname" name="name" required defaultValue={batch?.name} placeholder="February Air Cargo" className={input} /></div>
      <div><label className={label} htmlFor="eta">Expected arrival</label><input id="eta" name="expectedArrival" type="date" required defaultValue={batch?.expectedArrival} className={input} /></div>
      <div><label className={label} htmlFor="notes">Notes</label><input id="notes" name="notes" defaultValue={batch?.notes ?? ""} className={input} /></div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className={btnPrimary}>{pending ? "Saving…" : batch ? "Save batch" : "Create batch"}</button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
