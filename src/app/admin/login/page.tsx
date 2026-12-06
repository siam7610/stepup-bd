import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Owner login", robots: { index: false } };

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 shadow-2xl">
        <p className="font-display text-2xl font-extrabold">
          Step<span className="text-brand-500">Up</span> BD
        </p>
        <h1 className="mt-1 mb-6 text-sm text-gray-400">Owner dashboard</h1>
        <LoginForm />
      </div>
    </main>
  );
}
