import "dotenv/config";
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { agingBucket, applyPriceInTx, feeMatchesPrice, overpaymentProblem, recordPayment, splitInstallments, studentBalance } from "@/server/fees";
import { submissionWindow } from "@/server/assessments";
import { createStudent, createStudentSchema, deleteStudent, studentDeleteBlockers } from "@/server/students";
import { paymentSchema } from "@/server/fees";
import { isRealDate } from "@/lib/validation";
import { classify } from "@/server/results";
import { passwordSchema, profileSchema } from "@/server/profile";

after(() => prisma.$disconnect());

describe("classification (brief: Pass ≥40, Merit ≥60, Distinction ≥70)", () => {
  const cases: [number, string][] = [[0, "Fail"], [39, "Fail"], [40, "Pass"], [59, "Pass"], [60, "Merit"], [69, "Merit"], [70, "Distinction"], [100, "Distinction"]];
  for (const [mark, expected] of cases) test(`${mark} → ${expected}`, () => assert.equal(classify(mark), expected));
  test("non-submission is a Fail with no mark", () => assert.equal(classify(null, "NON_SUBMISSION"), "Fail"));

  test("database classify() agrees with the app at every boundary", async () => {
    for (const [mark, expected] of cases) {
      const [row] = await prisma.$queryRaw<{ c: string }[]>`SELECT classify(${mark}::smallint, 'MARKED') AS c`;
      assert.equal(row.c, expected, `mark ${mark}`);
    }
  });
});

describe("fee installments", () => {
  const start = new Date("2026-09-01T00:00:00Z");

  test("splits into whole pence and puts the remainder on the last one", () => {
    const parts = splitInstallments(new Prisma.Decimal("9250"), 3, start);
    assert.deepEqual(parts.map((p) => p.amount.toFixed(2)), ["3083.33", "3083.33", "3083.34"]);
    assert.equal(parts.reduce((s, p) => s.add(p.amount), new Prisma.Decimal(0)).toFixed(2), "9250.00");
  });

  test("spreads due dates across the year", () => {
    const parts = splitInstallments(new Prisma.Decimal("9250"), 3, start);
    assert.deepEqual(parts.map((p) => p.dueDate.toISOString().slice(0, 10)), ["2026-09-01", "2027-01-01", "2027-05-01"]);
  });

  test("a fully waived fee creates no installments", () => {
    assert.equal(splitInstallments(new Prisma.Decimal("0"), 3, start).length, 0);
  });

  test("aging buckets", () => {
    assert.deepEqual([1, 30, 31, 60, 61].map(agingBucket), ["0–30 days", "0–30 days", "31–60 days", "31–60 days", "60+ days"]);
  });
});

describe("submission window", () => {
  const deadline = new Date("2026-12-01T17:00:00Z");
  const closesAt = new Date("2026-12-08T17:00:00Z");
  const at = (iso: string) => new Date(iso);

  test("open until the deadline, inclusive", () => assert.equal(submissionWindow({ deadline, closesAt }, true, deadline).kind, "open"));
  test("late work accepted when nothing was submitted on time", () =>
    assert.equal(submissionWindow({ deadline, closesAt }, false, at("2026-12-02T09:00:00Z")).kind, "late-allowed"));
  test("an on-time submission can't be replaced after the deadline", () =>
    assert.equal(submissionWindow({ deadline, closesAt }, true, at("2026-12-02T09:00:00Z")).kind, "late-blocked"));
  test("closed after the cut-off", () => assert.equal(submissionWindow({ deadline, closesAt }, false, at("2026-12-09T00:00:00Z")).kind, "closed"));
  test("no cut-off means late work is always accepted", () =>
    assert.equal(submissionWindow({ deadline, closesAt: null }, false, at("2027-06-01T00:00:00Z")).kind, "late-allowed"));
});

describe("database guards (hold even if the app is bypassed)", () => {
  test("payments are append-only", async () => {
    const p = await prisma.payment.findFirst();
    assert.ok(p, "run npm run db:seed first");
    await assert.rejects(prisma.$executeRaw`UPDATE payments SET amount = 1 WHERE id = ${p.id}::uuid`, /append-only|IMMUTABLE|P0001/i);
    await assert.rejects(prisma.$executeRaw`DELETE FROM payments WHERE id = ${p.id}::uuid`, /append-only|IMMUTABLE|P0001/i);
  });

  test("audit log is append-only", async () => {
    const a = await prisma.auditLog.findFirst();
    assert.ok(a);
    await assert.rejects(prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${a.id}`);
  });

  test("a completed student can't be re-enrolled", async () => {
    const s = await prisma.student.findFirst({ where: { status: "COMPLETED" } });
    assert.ok(s);
    await assert.rejects(prisma.$executeRaw`UPDATE students SET status = 'ENROLLED' WHERE id = ${s.id}::uuid`);
  });

  test("a mark above 100 is rejected by a CHECK constraint", async () => {
    const g = await prisma.grade.findFirst({ where: { mark: { not: null } } });
    assert.ok(g);
    await assert.rejects(prisma.$executeRaw`UPDATE grades SET mark = 101 WHERE id = ${g.id}::uuid`);
  });
});

describe("payment can't exceed what's owed (D-072)", () => {
  const D = (v: string) => new Prisma.Decimal(v);
  test("paying up to what's owed is fine, including the whole balance at once", () => {
    assert.equal(overpaymentProblem(D("10000.00"), D("2000.00")), null);
    assert.equal(overpaymentProblem(D("10000.00"), D("10000.00")), null);
    assert.equal(overpaymentProblem(D("500.00"), D("499.99")), null);
  });
  test("more than owed is refused, saying the maximum", () => {
    const p = overpaymentProblem(D("1500.00"), D("2000.00"));
    assert.match(p!.message, /only owe/);
    assert.equal(p!.owed, "1500.00");
    assert.match(p!.field, /At most/);
    assert.ok(overpaymentProblem(D("500.00"), D("500.01")));
  });
  test("nothing owed (paid in full / full discount) or in credit: any payment is refused", () => {
    assert.match(overpaymentProblem(D("0"), D("0.01"))!.message, /Nothing is owed/);
    assert.match(overpaymentProblem(D("0"), D("15000.00"))!.message, /all fees are paid/);
    assert.match(overpaymentProblem(D("-150.00"), D("10.00"))!.message, /already .* in credit/);
  });
});

describe("payment race guard (D-076)", () => {
  test("recordPayment checks the balance inside its locked transaction and refuses more than owed", async () => {
    const s = await prisma.student.findFirst({ orderBy: { studentNumber: "asc" } });
    const staff = await prisma.staffUser.findFirst();
    assert.ok(s && staff, "run npm run db:seed first");
    const owed = await studentBalance(s.id);
    const tooMuch = (owed.gt(0) ? owed : new Prisma.Decimal(0)).add("0.01").toFixed(2);
    const before = await prisma.payment.count({ where: { studentId: s.id } });
    await assert.rejects(
      recordPayment(s.id, { amount: tooMuch, receivedOn: "2026-01-01", reference: `TEST-RACE-${Date.now()}` }, staff.id),
      (e: { code?: string }) => e.code === "OVERPAYMENT",
    );
    assert.equal(await prisma.payment.count({ where: { studentId: s.id } }), before, "nothing was written");
  });

  test("studentBalance gives the same answer inside a transaction", async () => {
    const s = await prisma.student.findFirst();
    assert.ok(s);
    const outside = await studentBalance(s.id);
    const inside = await prisma.$transaction((tx) => studentBalance(s.id, tx));
    assert.equal(inside.toFixed(2), outside.toFixed(2));
  });
});

describe("fee still on the current price (D-077)", () => {
  const D = (v: string) => new Prisma.Decimal(v);
  const price = { amount: D("12000.00"), installmentCount: 10 };
  test("same price, full plan → up to date", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("12000"), netAmount: D("12000"), installmentCount: 10 }, price), true));
  test("100% discount has 0 installments and is still up to date (was 'outdated' forever)", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("12000"), netAmount: D("0"), installmentCount: 0 }, price), true));
  test("net smaller than the count in pence makes fewer installments, still up to date", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("12000"), netAmount: D("0.05"), installmentCount: 1 }, price), true));
  test("price amount changed → outdated", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("11000"), netAmount: D("11000"), installmentCount: 10 }, price), false));
  test("installment count changed → outdated", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("12000"), netAmount: D("12000"), installmentCount: 3 }, price), false));
  test("100% discount after the price changed → outdated", () =>
    assert.equal(feeMatchesPrice({ baseAmount: D("11000"), netAmount: D("0"), installmentCount: 0 }, price), false));
});

describe("apply price with a 100% discount student (D-077)", () => {
  test("a second Apply is a no-op (rolled back, live data untouched)", async () => {
    const staff = await prisma.staffUser.findFirst();
    const fa = await prisma.feeAssignment.findFirst({
      where: { programmeFeeId: { not: null }, student: { status: "ENROLLED" }, installments: { none: { cancelledAt: { not: null } } } },
    });
    assert.ok(staff && fa, "run npm run db:seed first");
    const ROLLBACK = new Error("rollback");
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        // Turn this student's fee into a full scholarship: net 0, no installments.
        await tx.installment.deleteMany({ where: { feeAssignmentId: fa.id } });
        await tx.feeAssignment.update({ where: { id: fa.id }, data: { discountAmount: fa.baseAmount, netAmount: 0, discountReason: "Test full scholarship" } });
        await applyPriceInTx(tx, fa.programmeFeeId!, staff.id); // brings anyone else up to date
        const again = await applyPriceInTx(tx, fa.programmeFeeId!, staff.id);
        assert.deepEqual(again, { charged: 0, updated: 0, skipped: 0 });
        throw ROLLBACK;
      }, { timeout: 60_000 }),
      (e) => e === ROLLBACK,
    );
  });
});

describe("impossible dates are refused (D-078)", () => {
  test("real calendar dates only", () => {
    for (const d of ["2000-02-29", "2024-02-29", "2026-12-31", "1990-01-01"]) assert.equal(isRealDate(d), true, d);
    for (const d of ["2000-02-31", "2023-02-29", "2025-13-45", "2025-00-10", "2025-04-31", "2025-1-5", "", "abc"]) assert.equal(isRealDate(d), false, d);
  });
  const student = { fullName: "Test Person", email: "t@example.com", programmeId: "00000000-0000-4000-8000-000000000000", academicYearId: 1 };
  test("date of birth 2000-02-31 is rejected, not saved as 2 March", () => {
    const r = createStudentSchema.safeParse({ ...student, dateOfBirth: "2000-02-31" });
    assert.equal(r.success, false);
    assert.equal(r.error!.issues[0].path[0], "dateOfBirth");
  });
  test("payment date 2025-13-45 is a validation error, not a crash", () => {
    const r = paymentSchema.safeParse({ amount: "100", receivedOn: "2025-13-45", reference: "REF-123" });
    assert.equal(r.success, false);
    assert.equal(r.error!.issues[0].path[0], "receivedOn");
  });
  test("a real past payment date still passes", () =>
    assert.equal(paymentSchema.safeParse({ amount: "100", receivedOn: "2025-02-28", reference: "REF-123" }).success, true));
});

describe("enrolment status (D-079)", () => {
  const base = { fullName: "Test Person", email: "t@example.com", dateOfBirth: "2000-05-05", programmeId: "00000000-0000-4000-8000-000000000000", academicYearId: 1 };
  test("Enrolled, no reason needed", () => assert.equal(createStudentSchema.safeParse(base).success, true));
  test("Deferred needs a reason", () => {
    const r = createStudentSchema.safeParse({ ...base, status: "DEFERRED" });
    assert.equal(r.success, false);
    assert.equal(r.error!.issues[0].path[0], "statusReason");
    assert.equal(createStudentSchema.safeParse({ ...base, status: "DEFERRED", statusReason: "January start" }).success, true);
  });
  test("can't enrol straight into Withdrawn or Completed", () => {
    for (const status of ["WITHDRAWN", "COMPLETED"]) assert.equal(createStudentSchema.safeParse({ ...base, status, statusReason: "x" }).success, false, status);
  });
});

describe("going back to an earlier file (D-080)", () => {
  test("the database accepts version 3 with the same file as version 1 (rolled back)", async () => {
    const v1 = await prisma.submissionVersion.findFirst({ where: { versionNumber: 1 } });
    assert.ok(v1, "run npm run db:seed first");
    const ROLLBACK = new Error("rollback");
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const last = await tx.submissionVersion.findFirst({ where: { submissionId: v1.submissionId }, orderBy: { versionNumber: "desc" } });
        await tx.submissionVersion.create({
          data: { submissionId: v1.submissionId, versionNumber: last!.versionNumber + 1, storageKey: `test-${Date.now()}.pdf`, originalFilename: v1.originalFilename, mimeType: v1.mimeType, sizeBytes: v1.sizeBytes, sha256: v1.sha256, submittedAt: new Date() },
        });
        throw ROLLBACK;
      }),
      (e) => e === ROLLBACK,
    );
  });
  test("two versions with the same number are still refused", async () => {
    const v1 = await prisma.submissionVersion.findFirst({ where: { versionNumber: 1 } });
    assert.ok(v1);
    await assert.rejects(prisma.$executeRaw`INSERT INTO submission_versions (id, submission_id, version_number, storage_key, original_filename, mime_type, size_bytes, sha256, submitted_at)
      VALUES (gen_random_uuid(), ${v1.submissionId}::uuid, 1, ${"dup-" + Date.now()}, 'x.pdf', 'application/pdf', 10, ${"0".repeat(64)}, now())`);
  });
});

describe("deleting a student (D-098)", () => {
  const none = { payments: 0, submissions: 0, grades: 0 };
  test("no payments, submissions or grades: nothing blocks the delete", () => assert.equal(studentDeleteBlockers(none), null));
  test("payments only", () => {
    assert.equal(studentDeleteBlockers({ ...none, payments: 1 }), "1 payment belongs to them");
    assert.equal(studentDeleteBlockers({ ...none, payments: 3 }), "3 payments belong to them");
  });
  test("grades only", () => assert.equal(studentDeleteBlockers({ ...none, grades: 1 }), "1 grade belongs to them"));
  test("a mix lists each kind in plain words", () => {
    assert.equal(studentDeleteBlockers({ payments: 2, submissions: 0, grades: 1 }), "2 payments and 1 grade belong to them");
    assert.equal(studentDeleteBlockers({ payments: 1, submissions: 2, grades: 3 }), "1 payment, 2 submissions and 3 grades belong to them");
  });

  // Database tests: skipped when no database is reachable.
  let dbUp: Promise<boolean> | undefined;
  const hasDb = () => (dbUp ??= process.env.DATABASE_URL ? prisma.$queryRaw`SELECT 1`.then(() => true, () => false) : Promise.resolve(false));

  test("a student with a payment gets 409 IN_USE and is still there", async (t) => {
    if (!(await hasDb())) return t.skip("no test database");
    const staff = await prisma.staffUser.findFirst();
    const s = await prisma.student.findFirst({ where: { payments: { some: {} } } });
    assert.ok(staff && s, "run npm run db:seed first");
    await assert.rejects(deleteStudent(s.id, staff.id), (e: { status?: number; code?: string; message?: string }) =>
      e.status === 409 && e.code === "IN_USE" && /Withdraw them instead/.test(e.message ?? ""));
    assert.ok(await prisma.student.findUnique({ where: { id: s.id } }), "student is still there");
  });

  test("a new student with only an unpaid fee is deleted with their fee and installments, and it is audited", async (t) => {
    if (!(await hasDb())) return t.skip("no test database");
    const staff = await prisma.staffUser.findFirst();
    const price = await prisma.programmeFee.findFirst();
    assert.ok(staff && price, "run npm run db:seed first");
    const { student, feeAssigned } = await createStudent(
      { fullName: "Delete Test", email: `delete-test-${Date.now()}@example.com`, dateOfBirth: "2000-05-05", programmeId: price.programmeId, academicYearId: price.academicYearId, yearOfStudy: 1, status: "ENROLLED" },
      staff.id,
    );
    assert.equal(feeAssigned, true);
    const feeIds = (await prisma.feeAssignment.findMany({ where: { studentId: student.id }, select: { id: true } })).map((f) => f.id);
    assert.ok(feeIds.length > 0);
    assert.ok((await prisma.installment.count({ where: { feeAssignmentId: { in: feeIds } } })) > 0);

    assert.deepEqual(await deleteStudent(student.id, staff.id), { deleted: true });

    assert.equal(await prisma.student.findUnique({ where: { id: student.id } }), null);
    assert.equal(await prisma.feeAssignment.count({ where: { id: { in: feeIds } } }), 0);
    assert.equal(await prisma.installment.count({ where: { feeAssignmentId: { in: feeIds } } }), 0);
    const log = await prisma.auditLog.findFirst({ where: { entityType: "Student", entityId: student.id, action: "student.deleted" } });
    assert.ok(log, "an audit row is written");
    assert.equal(log.actorId, staff.id);
  });
});

describe("My profile validation (D-119)", () => {
  test("new password must be 8+ characters, match the repeat, and differ from the current one", () => {
    assert.equal(passwordSchema.safeParse({ current: "old-pass", next: "short", confirm: "short" }).success, false);
    assert.equal(passwordSchema.safeParse({ current: "old-pass", next: "longenough1", confirm: "longenough2" }).success, false);
    assert.equal(passwordSchema.safeParse({ current: "same-pass-1", next: "same-pass-1", confirm: "same-pass-1" }).success, false);
    assert.equal(passwordSchema.safeParse({ current: "old-pass", next: "longenough1", confirm: "longenough1" }).success, true);
  });
  test("profile email is trimmed and lowercased; empty name refused", () => {
    const r = profileSchema.parse({ name: " Pat Lee ", email: "  Pat.Lee@Example.EDU " });
    assert.deepEqual(r, { name: "Pat Lee", email: "pat.lee@example.edu" });
    assert.equal(profileSchema.safeParse({ name: "", email: "a@b.co" }).success, false);
  });
});
