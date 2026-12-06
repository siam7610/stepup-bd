import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";
import { getDb } from "@/db/client";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  const s = await getSettings(await getDb());
  return (
    <InfoPage title="Contact us">
      <section>
        <h2>Call or WhatsApp</h2>
        <p><a href={`tel:${s.supportPhone.replace(/\s/g, "")}`} className="text-lg font-semibold text-brand-400">{s.supportPhone}</a></p>
      </section>
      <section>
        <h2>Visit</h2>
        <p>{s.address}</p>
      </section>
      {(s.facebookUrl || s.instagramUrl) && (
        <section>
          <h2>Follow us</h2>
          <ul>
            {s.facebookUrl && <li><a href={s.facebookUrl} className="text-brand-400 underline" target="_blank" rel="noopener">Facebook</a></li>}
            {s.instagramUrl && <li><a href={s.instagramUrl} className="text-brand-400 underline" target="_blank" rel="noopener">Instagram</a></li>}
          </ul>
        </section>
      )}
    </InfoPage>
  );
}
