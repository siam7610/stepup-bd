import Link from "next/link";
import type { StoreSettings } from "@/server/settings";
import { Logo } from "./Logo";

export function Footer({ settings }: { settings: StoreSettings }) {
  return (
    <footer className="mt-20 border-t border-line bg-[#07080c]">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-gray-400">
            Shoes, clothes, gadgets, smartphones and computer parts imported from China, delivered across Bangladesh.
          </p>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-white">Shop</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><Link href="/shop?availability=IN_STOCK" className="hover:text-white">Ready to ship</Link></li>
            <li><Link href="/shop?availability=PRE_ORDER" className="hover:text-white">Pre-orders</Link></li>
            <li><Link href="/track" className="hover:text-white">Track your order</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-white">Help</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><Link href="/how-preorders-work" className="hover:text-white">How pre-orders work</Link></li>
            <li><Link href="/delivery-returns" className="hover:text-white">Delivery &amp; returns</Link></li>
            <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
            <li><Link href="/about" className="hover:text-white">About us</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-white">Contact</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><a href={`tel:${settings.supportPhone.replace(/\s/g, "")}`} className="hover:text-white">{settings.supportPhone}</a></li>
            <li>{settings.address}</li>
            <li className="flex gap-3 pt-1">
              {settings.facebookUrl && <a href={settings.facebookUrl} className="hover:text-white" rel="noopener" target="_blank">Facebook</a>}
              {settings.instagramUrl && <a href={settings.instagramUrl} className="hover:text-white" rel="noopener" target="_blank">Instagram</a>}
            </li>
          </ul>
          <div className="mt-4 flex gap-2 text-xs font-bold">
            <span className="rounded-md bg-[#e2136e] px-2 py-1 text-white">bKash</span>
            <span className="rounded-md bg-[#f6921e] px-2 py-1 text-white">Nagad</span>
            <span className="rounded-md bg-white/10 px-2 py-1 text-gray-200">Cash on Delivery</span>
          </div>
        </div>
      </div>
      <p className="border-t border-line/60 py-5 text-center text-xs text-gray-500">© {new Date().getFullYear()} StepUp BD · Chandpur, Bangladesh</p>
    </footer>
  );
}
