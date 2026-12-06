import { createHmac, timingSafeEqual } from "node:crypto";

// Session token = base64url(JSON payload) + "." + HMAC-SHA256 signature (D-045).
// Editing the cookie (e.g. changing the role or user id) breaks the signature, so it is rejected.

export type TokenPayload = { sub: string; role: "staff" | "student"; exp: number };

const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function createToken(payload: TokenPayload, secret: string) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data, secret)}`;
}

export function readToken(token: string | undefined, secret: string, now = Date.now()): TokenPayload | null {
  if (!token) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = Buffer.from(sign(data, secret));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString()) as TokenPayload;
    if (typeof p.sub !== "string" || (p.role !== "staff" && p.role !== "student") || typeof p.exp !== "number") return null;
    return p.exp > now ? p : null;
  } catch {
    return null;
  }
}
