import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "sub_admin";
export const SESSION_DAYS = 7;

const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSession(email: string, secret: string, now = new Date()): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(iat)
    .setExpirationTime(iat + SESSION_DAYS * 86_400)
    .sign(key(secret));
}

export async function verifySession(token: string, secret: string): Promise<{ email: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    return typeof payload.email === "string" ? { email: payload.email } : null;
  } catch {
    return null;
  }
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET must be set and at least 32 characters long");
  return s;
}
