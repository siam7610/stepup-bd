"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/admin/actions";
import { Logo } from "@/components/Logo";

const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/batches", label: "Import batches" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminNav({ email }: { email: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  return (
    <aside className="border-b border-line bg-[#07080c] md:sticky md:top-0 md:h-screen md:border-r md:border-b-0">
      <div className="flex items-center justify-between px-4 py-4">
        <div>
          <Logo href="/admin" className="text-lg sm:text-xl" />
          <p className="text-[11px] tracking-wide text-gray-500 uppercase">Owner dashboard</p>
        </div>
        <button className="rounded-lg border border-line px-2.5 py-1.5 text-sm md:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>Menu</button>
      </div>
      <nav className={`${open ? "block" : "hidden"} px-2 pb-4 md:block`}>
        <ul className="space-y-0.5">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} onClick={() => setOpen(false)}
                className={`block rounded-lg px-3 py-2 text-sm ${active(l.href) ? "bg-brand-500/15 font-semibold text-brand-400" : "text-gray-300 hover:bg-white/5"}`}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 border-t border-line px-3 pt-4 text-xs text-gray-500">
          <p className="truncate">{email}</p>
          <div className="mt-2 flex gap-3">
            <Link href="/" target="_blank" className="hover:text-white">View shop ↗</Link>
            <form action={logoutAction}><button className="hover:text-white">Sign out</button></form>
          </div>
        </div>
      </nav>
    </aside>
  );
}
