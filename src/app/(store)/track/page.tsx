import type { Metadata } from "next";
import { TrackForm } from "./TrackForm";

export const metadata: Metadata = { title: "Track your order" };

export default function TrackPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-extrabold text-white">Track your order</h1>
      <p className="mt-1 text-sm text-gray-400">Enter your order number (like SUB-10001) and the phone number you ordered with.</p>
      <TrackForm />
    </main>
  );
}
