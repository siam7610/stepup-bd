import Link from "next/link";
import { Logo } from "@/components/Logo";
import { btnPrimary } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <Logo />
      <h1 className="font-display text-4xl font-extrabold text-white">Page not found</h1>
      <p className="text-gray-400">This page doesn&apos;t exist, or the product is no longer available.</p>
      <Link href="/shop" className={btnPrimary}>Browse the shop</Link>
    </main>
  );
}
