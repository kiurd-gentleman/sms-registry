import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { dummyHash, verifyPassword } from "@/lib/password";
import { endSession, startSession } from "@/lib/session";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter your email address.")),
  password: z.string().min(1, "Enter your password.").max(200),
});

// Brute-force brake (D-046): 5 failures for one email lock it for 15 minutes.
// In memory, so it covers a single server instance; a shared store would be needed when scaled out.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

const BAD_LOGIN = () => new AppError(401, "BAD_CREDENTIALS", "Email or password is incorrect.");

type Role = "staff" | "student";

/**
 * One sign-in for everyone (D-052): no role switch. The email is looked up in both tables and the role
 * is the account whose password matches. Emails are kept unique across the two tables, so in practice
 * at most one account exists; if old data ever has both and both passwords match, staff wins.
 */
export async function login(input: z.infer<typeof loginSchema>) {
  const key = input.email;
  const f = failures.get(key);
  if (f && f.count >= MAX_FAILURES && f.until > Date.now()) {
    const minutes = Math.ceil((f.until - Date.now()) / 60000);
    throw new AppError(429, "LOCKED", `Too many failed attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
  }

  const [staff, student] = await Promise.all([
    prisma.staffUser.findFirst({ where: { email: input.email, isActive: true }, select: { id: true, passwordHash: true } }),
    prisma.student.findUnique({ where: { email: input.email }, select: { id: true, passwordHash: true } }),
  ]);

  // Always two scrypt checks (a dummy hash stands in for a missing account), so the response time
  // says nothing about whether the email exists or which table it is in.
  const dummy = await dummyHash();
  const [staffOk, studentOk] = await Promise.all([
    verifyPassword(input.password, staff?.passwordHash ?? dummy),
    verifyPassword(input.password, student?.passwordHash ?? dummy),
  ]);

  let match: { role: Role; id: string } | null = null;
  if (staff?.passwordHash && staffOk) match = { role: "staff", id: staff.id };
  else if (student?.passwordHash && studentOk) match = { role: "student", id: student.id };

  if (!match) {
    const prev = f && f.until > Date.now() ? f.count : 0;
    failures.set(key, { count: prev + 1, until: Date.now() + LOCK_MS });
    throw BAD_LOGIN();
  }

  failures.delete(key);
  await startSession(match.role, match.id);
  return { role: match.role, home: match.role === "staff" ? "/staff" : "/student" };
}

export const logout = endSession;
