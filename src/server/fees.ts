import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { AcademicYear, ProgrammeFee } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { todayDate, todayISO } from "@/lib/config";
import { planInstallments } from "@/lib/installment-plan";
import { formatMoney } from "@/lib/format";
import { isoDate } from "@/lib/validation";

const D = Prisma.Decimal;
// Staff type amounts the way they read them ("5,166.66", "£1,500"), so drop thousands commas, spaces and £ first (D-056).
const money = z
  .string()
  .transform((v) => v.replace(/[,\s£]/g, ""))
  .pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter an amount like 1250 or 1250.50."));
// Guarded: zod still runs refinements after a failed regex, and Decimal throws on bad input (was a 500, D-056).
const positiveMoney = money.refine((v) => { try { return new D(v).gt(0); } catch { return true; } }, "Amount must be more than zero.");

// ───────── Schedules ─────────

/** Split a net amount into n installments in whole pence; any remainder goes on the last one (maths in lib/installment-plan.ts). */
export function splitInstallments(net: Prisma.Decimal, n: number, start: Date) {
  return planInstallments(Math.round(net.mul(100).toNumber()), n, start).map((x) => ({ sequence: x.sequence, dueDate: x.dueDate, amount: new D(x.pence).div(100) }));
}

/**
 * D-077: is a student's fee still on this price? Compare the base amount and the number of installments the
 * price WOULD create for this fee's net amount — not the price's raw count. A 100% discount creates 0 installments,
 * and a net smaller than the count in pence creates fewer; both are up to date, not "outdated" forever.
 */
export function feeMatchesPrice(
  fa: { baseAmount: Prisma.Decimal; netAmount: Prisma.Decimal; installmentCount: number },
  price: { amount: Prisma.Decimal; installmentCount: number },
) {
  if (!new D(fa.baseAmount).eq(price.amount)) return false;
  const expected = planInstallments(Math.round(new D(fa.netAmount).mul(100).toNumber()), price.installmentCount, new Date(0)).length;
  return fa.installmentCount === expected;
}

export async function createFeeAssignment(
  tx: Tx,
  p: { studentId: string; programmeFee: ProgrammeFee; academicYear: AcademicYear; actorId: string; discount?: string; discountReason?: string },
) {
  const base = new D(p.programmeFee.amount);
  const discount = new D(p.discount ?? 0);
  if (discount.gt(base)) throw new AppError(400, "VALIDATION", "Discount can't exceed the fee.", { discount: "Too large." });
  const net = base.minus(discount);
  return tx.feeAssignment.create({
    data: {
      studentId: p.studentId,
      academicYearId: p.academicYear.id,
      programmeFeeId: p.programmeFee.id,
      baseAmount: base,
      discountAmount: discount,
      discountReason: discount.gt(0) ? p.discountReason ?? null : null,
      netAmount: net,
      createdById: p.actorId,
      installments: { create: splitInstallments(net, p.programmeFee.installmentCount, p.academicYear.startDate) },
    },
  });
}

// ───────── Reads ─────────

type StatusRow = { installment_id: string; unpaid: Prisma.Decimal; is_overdue: boolean; days_overdue: number | null };

export function agingBucket(days: number) {
  return days <= 30 ? "0–30 days" : days <= 60 ? "31–60 days" : "60+ days";
}

/** Everything the student account page needs: schedule with live status, ledger and totals. */
export async function getStudentAccount(studentId: string) {
  const asOf = todayISO();
  const [assignments, payments, statusRows] = await Promise.all([
    prisma.feeAssignment.findMany({
      where: { studentId },
      include: { installments: { orderBy: { sequence: "asc" } }, academicYear: true, createdBy: { select: { name: true } } },
      orderBy: { academicYear: { startYear: "asc" } },
    }),
    prisma.payment.findMany({
      where: { studentId },
      include: { recordedBy: { select: { name: true } }, reversedBy: { select: { id: true, reference: true } } },
      orderBy: [{ receivedOn: "asc" }, { recordedAt: "asc" }],
    }),
    prisma.$queryRaw<StatusRow[]>`SELECT installment_id, unpaid, is_overdue, days_overdue FROM installment_status(${asOf}::date) WHERE student_id = ${studentId}::uuid`,
  ]);
  const byId = new Map(statusRows.map((r) => [r.installment_id, r]));
  let due = new D(0);
  let overdue = new D(0);
  let onHold = new D(0);
  let worstDays = 0;
  const schedule = assignments.map((a) => ({
    ...a,
    installments: a.installments.map((i) => {
      const st = byId.get(i.id);
      if (!i.cancelledAt) due = due.plus(i.amount);
      if (st?.is_overdue) {
        overdue = overdue.plus(st.unpaid);
        worstDays = Math.max(worstDays, Number(st.days_overdue));
      }
      const unpaid = st ? new D(st.unpaid) : new D(0);
      // D-154: past its date and unpaid but not overdue → the student is Deferred, so it's on hold (still owed).
      const isOnHold = !i.cancelledAt && !st?.is_overdue && unpaid.gt(0) && i.dueDate.toISOString().slice(0, 10) < asOf;
      if (isOnHold) onHold = onHold.plus(unpaid);
      return { ...i, unpaid, isOverdue: Boolean(st?.is_overdue), daysOverdue: st?.days_overdue ?? null, isOnHold };
    }),
  }));
  const paid = payments.reduce((sum, p) => (p.type === "PAYMENT" ? sum.plus(p.amount) : sum.minus(p.amount)), new D(0));
  return {
    asOf,
    schedule,
    payments,
    totals: { due, paid, balance: due.minus(paid), overdue, onHold, worstDays, bucket: worstDays ? agingBucket(worstDays) : null },
  };
}

/** Balance for every student in one query (for lists). */
export async function balancesByStudent() {
  const rows = await prisma.$queryRaw<{ student_id: string; due: Prisma.Decimal; paid: Prisma.Decimal }[]>`
    SELECT s.id AS student_id,
      COALESCE((SELECT SUM(i.amount) FROM installments i JOIN fee_assignments fa ON fa.id = i.fee_assignment_id
                WHERE fa.student_id = s.id AND i.cancelled_at IS NULL), 0) AS due,
      COALESCE((SELECT SUM(CASE p.type WHEN 'PAYMENT' THEN p.amount ELSE -p.amount END) FROM payments p WHERE p.student_id = s.id), 0) AS paid
    FROM students s`;
  return new Map(rows.map((r) => [r.student_id, new D(r.due).minus(new D(r.paid))]));
}

/** Students with overdue installments as of today, worst first. Drives the dashboard flag. */
export async function overdueReport() {
  const asOf = todayISO();
  const rows = await prisma.$queryRaw<
    { student_id: string; student_number: string; full_name: string; status: string; programme: string; overdue: Prisma.Decimal; worst: number; oldest_due: Date }[]
  >`
    SELECT st.id AS student_id, st.student_number, st.full_name, st.status::text AS status, pr.code AS programme,
           SUM(x.unpaid) AS overdue, MAX(x.days_overdue) AS worst, MIN(x.due_date) AS oldest_due
    FROM installment_status(${asOf}::date) x
    JOIN students st ON st.id = x.student_id
    JOIN programmes pr ON pr.id = st.programme_id
    WHERE x.is_overdue
    GROUP BY st.id, pr.code
    ORDER BY MAX(x.days_overdue) DESC`;
  const students = rows.map((r) => ({ ...r, overdue: new D(r.overdue), worst: Number(r.worst), bucket: agingBucket(Number(r.worst)) }));
  const buckets = ["0–30 days", "31–60 days", "60+ days"].map((b) => {
    const inB = students.filter((s) => s.bucket === b);
    return { bucket: b, students: inB.length, amount: inB.reduce((a, s) => a.plus(s.overdue), new D(0)) };
  });
  const total = students.reduce((a, s) => a.plus(s.overdue), new D(0));
  return { asOf, students, buckets, total };
}

export async function hasOverdueFees(studentId: string) {
  const asOf = todayISO();
  const rows = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(*) AS n FROM installment_status(${asOf}::date) WHERE student_id = ${studentId}::uuid AND is_overdue`;
  return Number(rows[0]?.n ?? 0) > 0;
}

// ───────── Payments (append-only) ─────────

export const paymentSchema = z.object({
  amount: positiveMoney,
  receivedOn: isoDate.refine((d) => d <= todayISO(), "A payment can't be received in the future."),
  reference: z.string().trim().min(3, "Enter the bank or receipt reference.").max(64),
  method: z.enum(["BANK_TRANSFER", "CARD", "CASH", "CHEQUE", "SPONSOR", "OTHER"]).optional(),
  note: z.string().trim().max(500).optional(),
});

/** What the student owes right now: active installments − payments + reversals. Negative = in credit. */
export async function studentBalance(studentId: string, db: Tx | typeof prisma = prisma) {
  // Sequential, not Promise.all: inside a transaction both queries share one connection.
  const due = await db.installment.aggregate({ _sum: { amount: true }, where: { cancelledAt: null, feeAssignment: { studentId } } });
  const paid = await db.$queryRaw<{ net: Prisma.Decimal | null }[]>`
    SELECT SUM(CASE type WHEN 'PAYMENT' THEN amount ELSE -amount END) AS net FROM payments WHERE student_id = ${studentId}::uuid`;
  return new D(due._sum.amount ?? 0).minus(new D(paid[0]?.net ?? 0));
}

/**
 * Pure rule (D-072, replaces the D-070 confirm step): a payment may not be more than what is still owed.
 * Nothing owed (paid in full, full discount, already in credit) → no payment at all. Returns null when allowed.
 */
export function overpaymentProblem(owed: Prisma.Decimal, amount: Prisma.Decimal) {
  if (!amount.gt(owed)) return null;
  const message = owed.gt(0)
    ? `They only owe ${formatMoney(owed)}. A payment can't be more than what is still owed.`
    : owed.isZero()
      ? "Nothing is owed: all fees are paid. A payment can't be recorded."
      : `Nothing is owed: they are already ${formatMoney(owed.abs())} in credit. A payment can't be recorded.`;
  return { owed: owed.toFixed(2), message, field: owed.gt(0) ? `At most ${formatMoney(owed)}.` : "Nothing is owed." };
}

export async function recordPayment(studentId: string, input: z.infer<typeof paymentSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    // D-076: lock the student row so two payments recorded at the same moment are checked one after the other.
    // Without the lock both read the same balance, both pass, and together they create credit.
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM students WHERE id = ${studentId}::uuid FOR UPDATE`;
    if (!locked.length) throw notFound("Student");
    // Hard rule (D-072): never more than what's still owed, so a payment can't create credit.
    const problem = overpaymentProblem(await studentBalance(studentId, tx), new D(input.amount));
    if (problem) throw new AppError(409, "OVERPAYMENT", problem.message, { amount: problem.field }, { owed: problem.owed });
    return tx.payment.create({
      data: {
        studentId,
        type: "PAYMENT",
        amount: new D(input.amount),
        reference: input.reference,
        receivedOn: new Date(`${input.receivedOn}T00:00:00Z`),
        method: input.method ?? null,
        note: input.note || null,
        recordedById: actorId,
      },
    });
  });
}

export const reversalSchema = z.object({ reason: z.string().trim().min(3, "Give a reason, e.g. 'cheque bounced'.").max(500) });

/** Never edit or delete a payment: add a reversal linked to it. The DB enforces one reversal per payment. */
export async function reversePayment(paymentId: string, input: z.infer<typeof reversalSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
    if (!locked.length) throw notFound("Payment");
    const original = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { reversedBy: true } });
    if (original.type !== "PAYMENT") throw new AppError(400, "INVALID", "Only a payment can be reversed, not a reversal.");
    if (original.reversedBy) throw new AppError(409, "DUPLICATE", "This payment has already been reversed.");
    const reversal = await tx.payment.create({
      data: {
        studentId: original.studentId,
        type: "REVERSAL",
        amount: original.amount,
        reference: `REV-${original.reference}`.slice(0, 64),
        receivedOn: todayDate(),
        note: input.reason,
        reversesPaymentId: original.id,
        recordedById: actorId,
      },
    });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Payment", entityId: original.id, action: "payment.reversed",
      reason: input.reason, after: { reversalId: reversal.id, amount: original.amount.toString() },
    });
    return reversal;
  });
}

// ───────── Programme prices & per-student fees ─────────

export const programmeFeeSchema = z.object({
  programmeId: z.uuid("Choose a programme."),
  academicYearId: z.coerce.number().int().positive("Choose a year."),
  amount: positiveMoney,
  installmentCount: z.coerce.number().int().min(1, "At least 1.").max(12, "At most 12."),
});

/** Sets the price list. Existing student fees are NOT changed: they were copied at enrolment. */
export async function upsertProgrammeFee(input: z.infer<typeof programmeFeeSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const key = { programmeId_academicYearId: { programmeId: input.programmeId, academicYearId: input.academicYearId } };
    const before = await tx.programmeFee.findUnique({ where: key });
    const fee = await tx.programmeFee.upsert({
      where: key,
      create: { programmeId: input.programmeId, academicYearId: input.academicYearId, amount: new D(input.amount), installmentCount: input.installmentCount },
      update: { amount: new D(input.amount), installmentCount: input.installmentCount },
    });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "ProgrammeFee", entityId: fee.id, action: before ? "programme_fee.updated" : "programme_fee.created",
      before: before ? { amount: before.amount.toString(), installmentCount: before.installmentCount } : undefined,
      after: { amount: fee.amount.toString(), installmentCount: fee.installmentCount },
    });
    return fee;
  });
}

export const assignFeeSchema = z
  .object({
    academicYearId: z.coerce.number().int().positive("Choose a year."),
    discount: money.optional().or(z.literal("")),
    discountReason: z.string().trim().max(500).optional(),
  })
  .refine((v) => !(v.discount && new D(v.discount).gt(0) && !v.discountReason), {
    message: "A discount or scholarship needs a reason.",
    path: ["discountReason"],
  });

/** Assign (or re-price with a discount) a student's fee for a year, from the programme's price. */
export async function assignFee(studentId: string, input: z.infer<typeof assignFeeSchema>, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const student = await tx.student.findUnique({ where: { id: studentId } });
    if (!student) throw notFound("Student");
    const year = await tx.academicYear.findUnique({ where: { id: input.academicYearId } });
    if (!year) throw new AppError(400, "VALIDATION", "Unknown academic year.");
    const price = await tx.programmeFee.findUnique({
      where: { programmeId_academicYearId: { programmeId: student.programmeId, academicYearId: year.id } },
    });
    if (!price) throw new AppError(400, "NO_PRICE", `No fee is set for this programme in ${year.label}. Set it on the Programmes page first.`);

    const existing = await tx.feeAssignment.findUnique({
      where: { studentId_academicYearId: { studentId, academicYearId: year.id } },
      include: { installments: true },
    });
    if (existing?.installments.some((i) => i.cancelledAt)) {
      // D-053: a withdrawal cut this schedule (D-022). Rebuilding it would bring the cancelled installments back.
      throw new AppError(409, "SCHEDULE_CUT", `This student's ${year.label} plan was cut short when they withdrew, so it can't be re-priced.`);
    }
    if (existing) {
      // Re-pricing replaces the not-yet-cancelled schedule; payments are untouched (they belong to the student account).
      await tx.installment.deleteMany({ where: { feeAssignmentId: existing.id } });
      await tx.feeAssignment.delete({ where: { id: existing.id } });
    }
    const fa = await createFeeAssignment(tx, {
      studentId, programmeFee: price, academicYear: year, actorId,
      discount: input.discount || "0", discountReason: input.discountReason,
    });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "FeeAssignment", entityId: fa.id, action: existing ? "fee.repriced" : "fee.assigned",
      reason: input.discountReason,
      before: existing ? { net: existing.netAmount.toString(), discount: existing.discountAmount.toString() } : undefined,
      after: { net: fa.netAmount.toString(), discount: fa.discountAmount.toString() },
    });
    return fa;
  });
}

/**
 * The Fees page in one call (D-053): every programme × year, its price (if any), and who the price reaches.
 * - charged:  students whose fee was taken from this price and still matches it
 * - outdated: charged from this price before it changed (amount or number of installments differ)
 * - missing:  enrolled students registered in that programme and year with no fee for that year
 */
export async function feesOverview() {
  const [prices, programmes, years, assignments] = await Promise.all([
    prisma.programmeFee.findMany(),
    prisma.programme.findMany({ orderBy: { code: "asc" } }),
    prisma.academicYear.findMany({ orderBy: { startYear: "desc" } }),
    prisma.feeAssignment.findMany({
      where: { programmeFeeId: { not: null } },
      select: { programmeFeeId: true, baseAmount: true, netAmount: true, studentId: true, _count: { select: { installments: true } } },
    }),
  ]);
  // Students enrolled in a year but with no fee for that year (they may have fees for other years).
  const missingForYear = await prisma.$queryRaw<{ programme_id: string; academic_year_id: number; n: bigint }[]>`
    SELECT s.programme_id, s.academic_year_id, COUNT(*) AS n
    FROM students s
    WHERE s.status = 'ENROLLED'
      AND NOT EXISTS (SELECT 1 FROM fee_assignments fa WHERE fa.student_id = s.id AND fa.academic_year_id = s.academic_year_id)
    GROUP BY s.programme_id, s.academic_year_id`;
  const missing = new Map(missingForYear.map((r) => [`${r.programme_id}:${r.academic_year_id}`, Number(r.n)]));

  const rows = years.map((y) => ({
    year: { id: y.id, label: y.label, startDate: y.startDate.toISOString().slice(0, 10) },
    programmes: programmes.map((pr) => {
      const price = prices.find((p) => p.programmeId === pr.id && p.academicYearId === y.id) ?? null;
      const mine = price ? assignments.filter((a) => a.programmeFeeId === price.id) : [];
      const outdated = price ? mine.filter((a) => !feeMatchesPrice({ ...a, installmentCount: a._count.installments }, price)).length : 0;
      return {
        programme: { id: pr.id, code: pr.code, name: pr.name },
        price: price ? { id: price.id, amount: price.amount.toFixed(2), installmentCount: price.installmentCount } : null,
        charged: mine.length - outdated,
        outdated,
        missing: missing.get(`${pr.id}:${y.id}`) ?? 0,
      };
    }),
  }));
  return { years: rows };
}

/**
 * "Apply to students" on the Fees page (D-053). In one transaction:
 * - charges the price to enrolled students in that programme + year who have no fee for that year;
 * - re-prices enrolled students charged from an older version of this price, keeping their discount.
 * Skipped (reported back): withdrawn/cut schedules, and discounts larger than the new price.
 */
export async function applyPriceToStudents(programmeFeeId: string, actorId: string) {
  return prisma.$transaction((tx) => applyPriceInTx(tx, programmeFeeId, actorId));
}

/** The work of applyPriceToStudents inside a caller's transaction (also lets a test roll it back). */
export async function applyPriceInTx(tx: Tx, programmeFeeId: string, actorId: string) {
  {
    const price = await tx.programmeFee.findUnique({ where: { id: programmeFeeId }, include: { academicYear: true, programme: true } });
    if (!price) throw notFound("Programme price");
    const year = price.academicYear;

    const newcomers = await tx.student.findMany({
      where: { status: "ENROLLED", programmeId: price.programmeId, academicYearId: year.id, feeAssignments: { none: { academicYearId: year.id } } },
      select: { id: true },
    });
    for (const st of newcomers) {
      const fa = await createFeeAssignment(tx, { studentId: st.id, programmeFee: price, academicYear: year, actorId });
      await audit(tx, { actorType: "STAFF", actorId, entityType: "FeeAssignment", entityId: fa.id, action: "fee.assigned", after: { net: fa.netAmount.toString(), via: "apply-price" } });
    }

    const older = await tx.feeAssignment.findMany({
      where: { programmeFeeId: price.id, student: { status: "ENROLLED" } },
      include: { installments: true },
    });
    let updated = 0;
    const skipped: string[] = [];
    for (const fa of older) {
      if (feeMatchesPrice({ ...fa, installmentCount: fa.installments.length }, price)) continue;
      if (fa.installments.some((i) => i.cancelledAt)) { skipped.push(fa.studentId); continue; }
      if (fa.discountAmount.gt(price.amount)) { skipped.push(fa.studentId); continue; }
      await tx.installment.deleteMany({ where: { feeAssignmentId: fa.id } });
      await tx.feeAssignment.delete({ where: { id: fa.id } });
      const next = await createFeeAssignment(tx, {
        studentId: fa.studentId, programmeFee: price, academicYear: year, actorId,
        discount: fa.discountAmount.toString(), discountReason: fa.discountReason ?? undefined,
      });
      await audit(tx, {
        actorType: "STAFF", actorId, entityType: "FeeAssignment", entityId: next.id, action: "fee.repriced",
        before: { net: fa.netAmount.toString(), base: fa.baseAmount.toString() },
        after: { net: next.netAmount.toString(), base: next.baseAmount.toString(), via: "apply-price" },
      });
      updated++;
    }
    return { charged: newcomers.length, updated, skipped: skipped.length };
  }
}
