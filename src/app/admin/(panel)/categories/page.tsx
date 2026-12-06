import type { Metadata } from "next";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { getDb } from "@/db/client";
import { listCategories } from "@/server/catalog";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const categories = await listCategories(await getDb());
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="font-display text-2xl font-extrabold text-white">Categories</h1>
      <CategoryManager categories={categories} />
    </div>
  );
}
