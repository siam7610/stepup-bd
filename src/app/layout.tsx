import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: {
    default: "StepUp BD — Imported shoes, clothes & gadgets",
    template: "%s | StepUp BD",
  },
  description:
    "Shoes, clothes, gadgets, smartphones and computer parts imported from China, delivered across Bangladesh from Chandpur. Pre-order with a 30% advance.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="min-h-screen bg-ink font-sans text-gray-100 antialiased">{children}</body>
    </html>
  );
}
