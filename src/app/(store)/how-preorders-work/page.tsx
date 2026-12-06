import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { getDb } from "@/db/client";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "How pre-orders work" };

export default async function HowPreordersPage() {
  const s = await getSettings(await getDb());
  return (
    <InfoPage title="How pre-orders work" intro="Many of our products come in shipments from China. Pre-ordering lets you reserve one before it lands, usually at a better price.">
      <section>
        <h2>1. Reserve with an advance</h2>
        <p>Pay an advance (usually {s.defaultAdvancePercent}% of the item price, shown on each product) by bKash or Nagad. Enter your Transaction ID at checkout. We check every payment by hand. If we can&apos;t verify it within 24 hours, the order is cancelled automatically.</p>
      </section>
      <section>
        <h2>2. We import it</h2>
        <p>Each product belongs to a shipment batch (for example CN-JAN27) with an expected arrival date. Air cargo from China usually takes 2–4 weeks. Customs can sometimes add a few days.</p>
      </section>
      <section>
        <h2>3. It arrives in Chandpur</h2>
        <p>When the batch lands we check every item and update your order to &quot;Arrived in Bangladesh&quot;. You can follow every step on the <a href="/track" className="text-brand-400 underline">Track order</a> page.</p>
      </section>
      <section>
        <h2>4. Pay the rest on delivery</h2>
        <p>We send it by courier. You pay the remaining amount plus delivery when it reaches you.</p>
      </section>
      <section>
        <h2>If fewer units arrive than expected</h2>
        <p>Pre-orders are filled first come, first served. If your item didn&apos;t arrive in enough quantity, we cancel that item and <b className="text-white">refund your advance in full</b> to the number you paid from.</p>
      </section>
    </InfoPage>
  );
}
