"use server";

import { redirect } from "next/navigation";
import { login } from "@/server/auth";

export async function loginAction(_prev: string | null, form: FormData): Promise<string | null> {
  const result = await login(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (result === "ok") redirect("/admin");
  if (result === "locked") return "Too many attempts. Try again in 15 minutes.";
  if (result === "not_configured") return "Admin login is not set up yet. Add ADMIN_EMAIL, ADMIN_PASSWORD_HASH and SESSION_SECRET.";
  return "Wrong email or password.";
}
