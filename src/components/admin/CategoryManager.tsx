"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveCategoryAction } from "@/app/admin/actions";
import { btnGhost, btnPrimary, card, input } from "@/components/ui";

export function CategoryManager({ categories }: { categories: { id: string; name: string; slug: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [names, setNames] = useState<Record<string, string>>(Object.fromEntries(categories.map((c) => [c.id, c.name])));
  const [fresh, setFresh] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const save = (id: string | undefined, name: string, sort: number) => start(async () => {
    const r = await saveCategoryAction({ id, name, sort });
    setMsg(r.ok ? "Saved ✓" : r.error);
    if (r.ok) { if (!id) setFresh(""); router.refresh(); }
  });
  return (
    <div className="space-y-4">
      <ul className={`${card} divide-y divide-line`}>
        {categories.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 p-3">
            <input value={names[c.id] ?? ""} onChange={(e) => setNames({ ...names, [c.id]: e.target.value })} className={input} aria-label={`Name for ${c.name}`} />
            <span className="hidden text-xs text-gray-500 sm:block">/shop/{c.slug}</span>
            <button disabled={pending || names[c.id] === c.name} className={btnGhost} onClick={() => save(c.id, names[c.id], i)}>Save</button>
          </li>
        ))}
      </ul>
      <div className={`${card} flex gap-2 p-3`}>
        <input value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder="New category name" className={input} />
        <button disabled={pending || fresh.trim().length < 2} className={btnPrimary} onClick={() => save(undefined, fresh, categories.length)}>Add</button>
      </div>
      {msg && <p role="status" className="text-sm text-gray-300">{msg}</p>}
    </div>
  );
}
