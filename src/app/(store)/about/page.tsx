import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "About us" };

export default function AboutPage() {
  return (
    <InfoPage title="About StepUp BD" intro="We're a small import business in Chandpur, Bangladesh, bringing shoes, clothes, gadgets, smartphones and computer parts from China at fair prices.">
      <section>
        <h2>How we keep prices low</h2>
        <p>We buy directly from suppliers in Guangzhou, Shenzhen and Yiwu and bring goods in by air cargo in shared batches. Pre-orders tell us exactly what to bring, so we don&apos;t pay for stock nobody wants. We pass that saving on to you.</p>
      </section>
      <section>
        <h2>Why order from us</h2>
        <ul>
          <li>Clear arrival dates on every pre-order</li>
          <li>Small advance, the rest on delivery</li>
          <li>Full refund if we can&apos;t deliver</li>
          <li>Real people in Chandpur you can call</li>
        </ul>
      </section>
    </InfoPage>
  );
}
