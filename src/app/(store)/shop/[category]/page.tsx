import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShopView } from "@/components/ShopView";
import { getDb } from "@/db/client";
import { listCategories } from "@/server/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  const c = (await listCategories(await getDb())).find((x) => x.slug === category);
  return { title: c ? `${c.name} imported from China` : "Shop" };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { category } = await params;
  const categories = await listCategories(await getDb());
  if (!categories.some((c) => c.slug === category)) notFound();
  return <ShopView category={category} searchParams={await searchParams} />;
}
