import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { AppError, forbidden } from "./errors";
import { createToken, readToken, type TokenPayload } from "./token";

// Signed session cookie (D-045). The cookie only says *who*; the user is re-read from the
// database on every request, so a deactivated staff account or removed student loses access at once.
export const SESSION_COOKIE = "sms_session";
const MAX_AGE_SECONDS = 8 * 60 * 60; // one working day

export type Session =
  | { role: "staff"; staff: { id: string; name: string; email: string } }
  | { role: "student"; student: { id: string; fullName: string; studentNumber: string; email: string } };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new AppError(500, "CONFIG", "SESSION_SECRET is missing or shorter than 32 characters. See .env.example.");
  // The value in .env.example is public. Allowed only for the local demo, never for a real deployment.
  if (s.startsWith("change-me") && process.env.DEMO_MODE !== "true") {
    throw new AppError(500, "CONFIG", "SESSION_SECRET still has the example value. Generate a random one (see .env.example).");
  }
  return s;
}

/** The signed-in user, or null. Never throws for a missing, tampered or expired cookie. */
export async function getSession(): Promise<Session | null> {
  const p = readToken((await cookies()).get(SESSION_COOKIE)?.value, secret());
  if (!p) return null;
  if (p.role === "staff") {
    const staff = await prisma.staffUser.findFirst({ where: { id: p.sub, isActive: true }, select: { id: true, name: true, email: true } });
    return staff ? { role: "staff", staff } : null;
  }
  const student = await prisma.student.findUnique({ where: { id: p.sub }, select: { id: true, fullName: true, studentNumber: true, email: true } });
  return student ? { role: "student", student } : null;
}

export async function startSession(role: TokenPayload["role"], userId: string) {
  const token = createToken({ sub: userId, role, exp: Date.now() + MAX_AGE_SECONDS * 1000 }, secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // not readable by page scripts
    sameSite: "lax", // not sent on cross-site POSTs (CSRF)
    // HTTPS-only in production. COOKIE_SECURE="false" allows a production build served over plain http:// (Docker, D-137).
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Please sign in.");

export async function requireSession() {
  const s = await getSession();
  if (!s) throw unauthenticated();
  return s;
}

export async function requireStaff() {
  const s = await requireSession();
  if (s.role !== "staff") throw forbidden("Staff only.");
  return s.staff;
}

export async function requireStudent() {
  const s = await requireSession();
  if (s.role !== "student") throw forbidden("Students only.");
  return s.student;
}

/*
 * Page guards (D-105). Pages and their layout render in parallel, so a page can run before the layout's redirect.
 * Pages use these, which send the visitor to the right place; API routes and actions keep requireStaff/requireStudent (401/403).
 */
export async function pageStaff() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "staff") redirect("/student");
  return s.staff;
}

export async function pageStudent() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "student") redirect("/staff");
  return s.student;
}
