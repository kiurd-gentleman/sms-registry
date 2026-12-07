import { z } from "zod";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { DEMO_NOTES, demoMode } from "@/lib/demo";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";

/** "My profile": staff edit own name/email + password (D-119); students view details + change password (D-122). Every change is audited. */

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
});

export const passwordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password.").max(200),
    next: z.string().min(8, "Use at least 8 characters.").max(200),
    confirm: z.string().max(200),
  })
  .refine((v) => v.next === v.confirm, { message: "The two new passwords don't match.", path: ["confirm"] })
  .refine((v) => v.next !== v.current, { message: "Choose a password different from the current one.", path: ["next"] });

/** In the public demo the seeded accounts are shared: their email and password stay as listed on the sign-in page. */
const demoLocked = (email: string) => demoMode() && email in DEMO_NOTES;

export async function getStaffProfile(id: string) {
  const s = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, name: true, email: true, createdAt: true } });
  if (!s) throw new AppError(404, "NOT_FOUND", "Account not found.");
  const [payments, grades, aiRuns, lastChange] = await Promise.all([
    prisma.payment.count({ where: { recordedById: id } }),
    prisma.grade.count({ where: { markedById: id } }),
    prisma.aiRun.count({ where: { staffId: id } }),
    prisma.auditLog.findFirst({ where: { entityType: "staff_user", entityId: id, action: "staff.password_changed" }, orderBy: { occurredAt: "desc" }, select: { occurredAt: true } }),
  ]);
  return { ...s, locked: demoLocked(s.email), stats: { payments, grades, aiRuns }, passwordChangedAt: lastChange?.occurredAt ?? null };
}

export async function updateStaffProfile(id: string, input: z.infer<typeof profileSchema>) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.staffUser.findUnique({ where: { id }, select: { name: true, email: true } });
    if (!before) throw new AppError(404, "NOT_FOUND", "Account not found.");
    if (input.email !== before.email) {
      if (demoLocked(before.email)) throw new AppError(403, "DEMO_LOCKED", "Demo accounts keep their email so everyone can sign in.", { email: "Demo accounts keep their email so everyone can sign in." });
      // Emails are unique across staff and students (D-052): one email = one sign-in.
      const [staff, student] = await Promise.all([
        tx.staffUser.findUnique({ where: { email: input.email }, select: { id: true } }),
        tx.student.findUnique({ where: { email: input.email }, select: { id: true } }),
      ]);
      if (staff || student) throw new AppError(409, "DUPLICATE", "This email is already used by another account.", { email: "This email is already used by another account." });
    }
    if (input.name === before.name && input.email === before.email) return { ...before, changed: false };
    const after = await tx.staffUser.update({ where: { id }, data: { name: input.name, email: input.email }, select: { name: true, email: true } });
    await audit(tx, { actorType: "STAFF", actorId: id, entityType: "staff_user", entityId: id, action: "staff.profile_updated", before, after });
    return { ...after, changed: true };
  });
}

export async function changeStaffPassword(id: string, input: z.infer<typeof passwordSchema>) {
  const s = await prisma.staffUser.findUnique({ where: { id }, select: { email: true, passwordHash: true } });
  if (!s) throw new AppError(404, "NOT_FOUND", "Account not found.");
  if (demoLocked(s.email)) throw new AppError(403, "DEMO_LOCKED", "Demo accounts keep the password shown on the sign-in page.");
  if (!(await verifyPassword(input.current, s.passwordHash))) {
    throw new AppError(400, "VALIDATION", "Your current password is not correct.", { current: "Your current password is not correct." });
  }
  const passwordHash = await hashPassword(input.next);
  await prisma.$transaction(async (tx) => {
    await tx.staffUser.update({ where: { id }, data: { passwordHash } });
    // No password or hash in the audit row, only that it happened.
    await audit(tx, { actorType: "STAFF", actorId: id, entityType: "staff_user", entityId: id, action: "staff.password_changed" });
  });
  return { ok: true };
}

/** Student "My profile" (D-122): everything the Registry holds about them, read-only (staff own these details). */
export async function getStudentProfile(id: string) {
  const s = await prisma.student.findUnique({ where: { id }, include: { programme: true, academicYear: true } });
  if (!s) throw new AppError(404, "NOT_FOUND", "Account not found.");
  const lastChange = await prisma.auditLog.findFirst({ where: { entityType: "student", entityId: id, action: "student.password_changed" }, orderBy: { occurredAt: "desc" }, select: { occurredAt: true } });
  return { student: s, locked: demoLocked(s.email), passwordChangedAt: lastChange?.occurredAt ?? null };
}

/** Student changes their own password (D-122): same rules as staff. */
export async function changeStudentPassword(id: string, input: z.infer<typeof passwordSchema>) {
  const s = await prisma.student.findUnique({ where: { id }, select: { email: true, passwordHash: true } });
  if (!s) throw new AppError(404, "NOT_FOUND", "Account not found.");
  if (demoLocked(s.email)) throw new AppError(403, "DEMO_LOCKED", "Demo accounts keep the password shown on the sign-in page.");
  if (!(await verifyPassword(input.current, s.passwordHash))) {
    throw new AppError(400, "VALIDATION", "Your current password is not correct.", { current: "Your current password is not correct." });
  }
  const passwordHash = await hashPassword(input.next);
  await prisma.$transaction(async (tx) => {
    await tx.student.update({ where: { id }, data: { passwordHash } });
    await audit(tx, { actorType: "STUDENT", actorId: id, entityType: "student", entityId: id, action: "student.password_changed" });
  });
  return { ok: true };
}
