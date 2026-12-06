import type { Metadata } from "next";
import { ShopView } from "@/components/ShopView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shop" };

export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ShopView searchParams={await searchParams} />;
}
