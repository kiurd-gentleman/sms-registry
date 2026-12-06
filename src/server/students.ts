import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { EnrolmentStatus } from "@/generated/prisma/enums";
import { prisma, type Tx } from "@/lib/db";
import { PAGE_SIZE, pageInfo } from "@/lib/pagination";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { todayDate } from "@/lib/config";
import { createFeeAssignment } from "./fees";
import { hashPassword, temporaryPassword } from "@/lib/password";
import { isoDate } from "@/lib/validation";

/**
 * One email = one person across both login tables (D-052). Sign-in has no role switch, so the server
 * finds the role from the email; a student may not reuse an email that a staff account already has.
 */
async function assertEmailNotStaff(tx: Tx, email: string) {
  const staff = await tx.staffUser.findUnique({ where: { email }, select: { id: true } });
  if (staff) throw new AppError(409, "DUPLICATE", "This email is already used by a staff account.", { email: "This email is already used by a staff account." });
}

const STATUSES = ["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"] as const;

const studentFields = z.object({
  fullName: z.string().trim().min(2, "Enter the full name.").max(200),
  email: z.email("Enter a valid email.").trim().toLowerCase().max(254),
  dateOfBirth: isoDate.refine((d) => {
    const age = (Date.now() - Date.parse(d)) / (365.25 * 864e5);
    return age >= 15 && age <= 100;
  }, "Student must be between 15 and 100 years old."),
  programmeId: z.uuid("Choose a programme."),
  academicYearId: z.coerce.number().int().positive("Choose an academic year."),
  yearOfStudy: z.coerce.number().int().min(1).max(10).default(1),
  // D-079: a new student starts Enrolled, or Deferred (delayed start) with a reason. Withdrawn/Completed only via
  // the status change, which checks the allowed moves, needs a reason and cancels future installments.
  status: z.enum(["ENROLLED", "DEFERRED"], "A new student can only be Enrolled or Deferred.").default("ENROLLED"),
  statusReason: z.string().trim().max(500).optional(),
});

export const createStudentSchema = studentFields.refine((v) => v.status !== "DEFERRED" || !!v.statusReason, {
  message: "Give a reason for the deferral.",
  path: ["statusReason"],
});

export const updateStudentSchema = studentFields.pick({ fullName: true, email: true, dateOfBirth: true, yearOfStudy: true });

// Mirrors the database trigger enforce_status_transition (the DB is the backstop).
export const ALLOWED_TRANSITIONS: Record<EnrolmentStatus, EnrolmentStatus[]> = {
  ENROLLED: ["DEFERRED", "WITHDRAWN", "COMPLETED"],
  DEFERRED: ["ENROLLED", "WITHDRAWN"],
  WITHDRAWN: [],
  COMPLETED: [],
};

export const changeStatusSchema = z
  .object({ status: z.enum(STATUSES), reason: z.string().trim().max(500).optional() })
  .refine((v) => !(["DEFERRED", "WITHDRAWN"].includes(v.status) && !v.reason), {
    message: "A reason is required to defer or withdraw a student.",
    path: ["reason"],
  });

export type StudentFilters = { q?: string; programmeId?: string; status?: string; academicYearId?: string };

function studentWhere(f: StudentFilters): Prisma.StudentWhereInput {
  const where: Prisma.StudentWhereInput = {};
  const q = f.q?.trim();
  if (q) {
    where.OR = [
      { fullName: { contains: q, mode: "insensitive" } },
      { studentNumber: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }
  if (f.programmeId) where.programmeId = f.programmeId;
  if (f.status && (STATUSES as readonly string[]).includes(f.status)) where.status = f.status as EnrolmentStatus;
  if (f.academicYearId && Number(f.academicYearId)) where.academicYearId = Number(f.academicYearId);
  return where;
}

const listInclude = {
  programme: { select: { code: true, name: true } },
  academicYear: { select: { label: true } },
  // D-098: lets each row know up front whether Delete is possible; the server re-checks on delete.
  _count: { select: { payments: true, submissions: true, grades: true } },
} as const;

/** Unpaged (API, capped at 500). */
export async function listStudents(f: StudentFilters) {
  return prisma.student.findMany({ where: studentWhere(f), include: listInclude, orderBy: { studentNumber: "asc" }, take: 500 });
}

/** One page of the Students list (D-068): count + skip/take in the database. */
export async function listStudentsPage(f: StudentFilters, page: number, size = PAGE_SIZE) {
  const where = studentWhere(f);
  const total = await prisma.student.count({ where });
  const { skip, ...info } = pageInfo(total, page, size);
  const rows = await prisma.student.findMany({ where, include: listInclude, orderBy: { studentNumber: "asc" }, skip, take: size });
  return { rows, info };
}

/** Atomic per-year counter: concurrent enrolments can never receive the same number. */
async function nextStudentNumber(tx: Tx, year: number) {
  const rows = await tx.$queryRaw<{ last_value: number }[]>`
    INSERT INTO student_number_sequences (year, last_value) VALUES (${year}, 1)
    ON CONFLICT (year) DO UPDATE SET last_value = student_number_sequences.last_value + 1
    RETURNING last_value`;
  return `SMS-${year}-${String(rows[0].last_value).padStart(4, "0")}`;
}

export async function createStudent(input: z.infer<typeof createStudentSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const [year, programme] = await Promise.all([
      tx.academicYear.findUnique({ where: { id: input.academicYearId } }),
      tx.programme.findUnique({ where: { id: input.programmeId } }),
    ]);
    if (!year) throw new AppError(400, "VALIDATION", "Choose an academic year.", { academicYearId: "Unknown academic year." });
    if (!programme) throw new AppError(400, "VALIDATION", "Choose a programme.", { programmeId: "Unknown programme." });

    await assertEmailNotStaff(tx, input.email);
    const studentNumber = await nextStudentNumber(tx, year.startYear);
    // One-time sign-in password (D-047): only its hash is stored; the plain text is returned once to staff.
    const initialPassword = temporaryPassword();
    const student = await tx.student.create({
      data: {
        studentNumber,
        fullName: input.fullName,
        email: input.email,
        dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
        programmeId: input.programmeId,
        academicYearId: input.academicYearId,
        yearOfStudy: input.yearOfStudy,
        status: input.status,
        statusReason: input.status === "DEFERRED" ? input.statusReason : null,
        passwordHash: await hashPassword(initialPassword),
      },
    });

    // Fee is copied from the programme's price for that year (if one is set).
    const price = await tx.programmeFee.findUnique({
      where: { programmeId_academicYearId: { programmeId: input.programmeId, academicYearId: input.academicYearId } },
    });
    if (price) await createFeeAssignment(tx, { studentId: student.id, programmeFee: price, academicYear: year, actorId });

    await audit(tx, { actorType: "STAFF", actorId, entityType: "Student", entityId: student.id, action: "student.enrolled", reason: input.status === "DEFERRED" ? input.statusReason : undefined, after: { studentNumber, programme: programme.code, year: year.label, status: input.status } });
    return { student, feeAssigned: Boolean(price), initialPassword };
  });
}

export async function updateStudent(id: string, input: z.infer<typeof updateStudentSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.student.findUnique({ where: { id } });
    if (!before) throw notFound("Student");
    if (input.email !== before.email) await assertEmailNotStaff(tx, input.email);
    const after = await tx.student.update({
      where: { id },
      data: { fullName: input.fullName, email: input.email, dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`), yearOfStudy: input.yearOfStudy },
    });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Student", entityId: id, action: "student.updated",
      before: { fullName: before.fullName, email: before.email, dateOfBirth: before.dateOfBirth, yearOfStudy: before.yearOfStudy },
      after: { fullName: after.fullName, email: after.email, dateOfBirth: after.dateOfBirth, yearOfStudy: after.yearOfStudy },
    });
    return after;
  });
}

export async function changeStatus(id: string, input: z.infer<typeof changeStatusSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.student.findUnique({ where: { id } });
    if (!s) throw notFound("Student");
    if (s.status === input.status) throw new AppError(400, "NO_CHANGE", "The student already has this status.");
    if (!ALLOWED_TRANSITIONS[s.status].includes(input.status)) {
      throw new AppError(400, "INVALID_TRANSITION", `A ${s.status.toLowerCase()} student can't be changed to ${input.status.toLowerCase()}.`);
    }
    const updated = await tx.student.update({
      where: { id },
      data: { status: input.status, statusReason: input.reason ?? null, statusChangedAt: new Date() },
    });

    // Withdrawal: what was already due is still owed; future installments are cancelled.
    let cancelled = 0;
    if (input.status === "WITHDRAWN") {
      const r = await tx.installment.updateMany({
        where: { cancelledAt: null, dueDate: { gt: todayDate() }, feeAssignment: { studentId: id } },
        data: { cancelledAt: new Date(), cancelReason: `Student withdrawn: ${input.reason}` },
      });
      cancelled = r.count;
    }
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Student", entityId: id, action: "student.status_changed",
      reason: input.reason, before: { status: s.status }, after: { status: input.status, futureInstallmentsCancelled: cancelled },
    });
    return { student: updated, cancelledInstallments: cancelled };
  });
}

export type StudentHistoryCounts = { payments: number; submissions: number; grades: number };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Why a student can't be deleted (D-098), in plain words, or null if nothing blocks it. Payments, submissions and
 * grades are finance/academic history and are never cascaded away (FKs are Restrict); such a student is Withdrawn instead.
 */
export function studentDeleteBlockers(c: StudentHistoryCounts): string | null {
  const parts = [
    c.payments > 0 && plural(c.payments, "payment", "payments"),
    c.submissions > 0 && plural(c.submissions, "submission", "submissions"),
    c.grades > 0 && plural(c.grades, "grade", "grades"),
  ].filter((p): p is string => !!p);
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const total = c.payments + c.submissions + c.grades;
  return `${list} ${total === 1 ? "belongs" : "belong"} to them`;
}

/**
 * Delete a student with no history (D-098). The row is locked and the history re-counted inside the transaction, so a
 * payment recorded at the same moment can't slip past the check. Their (unpaid) fee charges go with them; installments
 * cascade. The student-number sequence is not rolled back.
 */
export async function deleteStudent(id: string, actorId: string) {
  if (!z.uuid().safeParse(id).success) throw notFound("Student");
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM students WHERE id = ${id}::uuid FOR UPDATE`;
    if (locked.length === 0) throw notFound("Student");
    const s = await tx.student.findUniqueOrThrow({
      where: { id },
      include: { programme: { select: { code: true } }, _count: { select: { payments: true, submissions: true, grades: true } } },
    });
    const blocker = studentDeleteBlockers(s._count);
    if (blocker) {
      throw new AppError(409, "IN_USE", `Can't delete ${s.fullName}: ${blocker}. Withdraw them instead.`, undefined, s._count);
    }
    const fees = await tx.feeAssignment.deleteMany({ where: { studentId: id } });
    await tx.student.delete({ where: { id } });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Student", entityId: id, action: "student.deleted",
      before: { studentNumber: s.studentNumber, fullName: s.fullName, email: s.email, programme: s.programme.code, status: s.status, feeChargesRemoved: fees.count },
    });
    return { deleted: true };
  });
}

export async function getStudent(id: string) {
  const s = await prisma.student.findUnique({
    where: { id },
    include: { programme: true, academicYear: true },
  });
  if (!s) throw notFound("Student");
  return s;
}

export async function referenceData() {
  const [programmes, years] = await Promise.all([
    prisma.programme.findMany({ orderBy: { code: "asc" } }),
    prisma.academicYear.findMany({ orderBy: { startYear: "desc" } }),
  ]);
  return { programmes, years };
}
