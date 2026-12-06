import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { getDb } from "@/db/client";
import { getActiveBatch, listCategories } from "@/server/catalog";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const db = await getDb();
  const [categories, batch, settings] = await Promise.all([listCategories(db), getActiveBatch(db), getSettings(db)]);
  return (
    <CartProvider>
      <Header categories={categories} batch={batch} supportPhone={settings.supportPhone} />
      <div className="min-h-[60vh]">{children}</div>
      <Footer settings={settings} />
    </CartProvider>
  );
}
