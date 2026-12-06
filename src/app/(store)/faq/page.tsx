import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "FAQ" };

const FAQ: [string, string][] = [
  ["How long does a pre-order take?", "Each product shows its batch's expected arrival date. Air cargo from China usually takes 2–4 weeks."],
  ["Why do I pay an advance?", "We pay our supplier in China before your item ships. The advance covers part of that cost. The rest you pay on delivery."],
  ["Is my advance safe?", "Yes. If we can't deliver your item, we refund the advance in full. You can track your order at any time."],
  ["How do I pay by bKash or Nagad?", "At checkout we show our merchant number and the exact amount. Use Send Money, then enter the Transaction ID you receive."],
  ["Can I pay everything on delivery?", "Yes, for in-stock items. Pre-order items need an advance."],
  ["Do you deliver outside Chandpur?", "Yes, everywhere in Bangladesh by courier."],
  ["Are the products original?", "Each product page describes exactly what you get, including whether it is a branded or unbranded item."],
];

export default function FaqPage() {
  return (
    <InfoPage title="Frequently asked questions">
      {FAQ.map(([q, a]) => (
        <section key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </section>
      ))}
    </InfoPage>
  );
}
