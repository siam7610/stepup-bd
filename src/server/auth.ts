import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifyPassword } from "./password";
import { SESSION_COOKIE, SESSION_DAYS, sessionSecret, signSession, verifySession } from "./session";

const WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 5;
const failures = new Map<string, { count: number; first: number }>();

async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export type LoginResult = "ok" | "invalid" | "locked" | "not_configured";

export async function login(email: string, password: string): Promise<LoginResult> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!adminEmail || !hash || !process.env.SESSION_SECRET) return "not_configured";

  const ip = await clientIp();
  const now = Date.now();
  const f = failures.get(ip);
  if (f && now - f.first < WINDOW_MS && f.count >= MAX_FAILS) return "locked";

  const ok = email.trim().toLowerCase() === adminEmail && (await verifyPassword(password, hash));
  if (!ok) {
    const fresh = !f || now - f.first >= WINDOW_MS;
    failures.set(ip, { count: fresh ? 1 : f.count + 1, first: fresh ? now : f.first });
    return "invalid";
  }
  failures.delete(ip);
  const token = await signSession(adminEmail, sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return "ok";
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentAdmin(): Promise<{ email: string } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !process.env.SESSION_SECRET) return null;
  return verifySession(token, sessionSecret());
}

/** Call at the top of every admin page and admin server action. */
export async function requireAdmin(): Promise<{ email: string }> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
