import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { getDb } from "@/db/client";
import { formatTaka } from "@/lib/domain/money";
import { DELIVERY_ZONES, ZONE_LABEL } from "@/lib/domain/types";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delivery & returns" };

export default async function DeliveryReturnsPage() {
  const s = await getSettings(await getDb());
  return (
    <InfoPage title="Delivery & returns">
      <section>
        <h2>Delivery charges</h2>
        <ul>{DELIVERY_ZONES.map((z) => <li key={z}>{ZONE_LABEL[z]}: {formatTaka(s.deliveryFees[z])}</li>)}</ul>
        <p className="mt-2">In-stock items ship within 1–3 days. Pre-order items ship as soon as their batch arrives. If your order mixes both, it ships together.</p>
      </section>
      <section>
        <h2>Payment</h2>
        <ul>
          <li>In-stock items: Cash on Delivery, or pay in full by bKash or Nagad.</li>
          <li>Pre-order items: pay the advance shown on the product by bKash or Nagad. Pay the rest on delivery.</li>
        </ul>
      </section>
      <section>
        <h2>Cancellations and refunds</h2>
        <ul>
          <li>If you cancel a pre-order after we&apos;ve confirmed it, the advance is not refundable. We have already paid our supplier for your item.</li>
          <li>If we can&apos;t deliver your item (for example, a shipment arrives short), we refund your advance in full.</li>
          <li>Unverified payments are cancelled after 24 hours and the item is released.</li>
        </ul>
      </section>
      <section>
        <h2>Returns and exchanges</h2>
        <p>Please check your parcel in front of the delivery person. If an item is damaged or wrong, refuse it or call us on {s.supportPhone} within 24 hours and we&apos;ll arrange a replacement or refund. Size exchanges for shoes and clothes are possible within 3 days if the item is unused and has its tags.</p>
      </section>
    </InfoPage>
  );
}
