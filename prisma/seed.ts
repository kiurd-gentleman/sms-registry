/**
 * Demo data that tells a story: every student shows one Registry edge case.
 * Dates are RELATIVE TO TODAY, so "overdue", "late" and "closed" always demo correctly
 * whenever the seed is run. It goes through the real service layer, so business rules,
 * Student ID generation and audit rows are exercised exactly as in the app.
 *
 *   npm run db:seed      (wipes and reloads demo data)
 */
import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { storage } from "@/lib/storage";
import { hashPassword } from "@/lib/password";
import { DEMO_PASSWORDS } from "@/lib/demo";
import { createStudent, changeStatus } from "@/server/students";
import { assignFee, recordPayment, reversePayment, upsertProgrammeFee } from "@/server/fees";
import { saveGrade, releaseResults } from "@/server/results";

const DAY = 864e5;
const now = new Date();
const midnightUTC = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const today = midnightUTC(now);
const daysFromToday = (n: number) => new Date(today.getTime() + n * DAY);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const at17 = (d: Date) => new Date(d.getTime() + 17 * 3600e3); // deadlines at 17:00 UTC

async function reset() {
  // TRUNCATE is not blocked by the append-only row triggers (they guard UPDATE/DELETE).
  await prisma.$executeRawUnsafe(`TRUNCATE audit_logs, grades, submission_versions, submissions, assessments, modules,
    payments, installments, fee_assignments, students, student_number_sequences, programme_fees, programmes,
    academic_years, staff_users RESTART IDENTITY CASCADE`);
}

function tinyPdf(text: string) {
  return Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\n% ${text}\ntrailer<</Root 1 0 R>>\n%%EOF\n`);
}

/** Seeded submissions are written directly so they can carry past timestamps (the API always uses "now"). */
async function seedSubmission(studentId: string, assessmentId: string, uploads: { at: Date; name: string }[]) {
  const sub = await prisma.submission.create({ data: { studentId, assessmentId, lastSubmittedAt: uploads[uploads.length - 1].at } });
  for (const [i, u] of uploads.entries()) {
    const data = tinyPdf(`${u.name} v${i + 1} ${randomUUID()}`);
    const storageKey = `${randomUUID()}.pdf`;
    await storage.put(storageKey, data);
    await prisma.submissionVersion.create({
      data: {
        submissionId: sub.id, versionNumber: i + 1, storageKey, originalFilename: u.name, mimeType: "application/pdf",
        sizeBytes: data.length, sha256: createHash("sha256").update(data).digest("hex"), submittedAt: u.at,
      },
    });
  }
}

async function main() {
  await reset();

  const staff = await prisma.staffUser.create({ data: { name: "Registry Officer (demo)", email: "registry@example.edu", passwordHash: await hashPassword(DEMO_PASSWORDS.staff) } });
  const marker = await prisma.staffUser.create({ data: { name: "Module Leader (demo)", email: "module.leader@example.edu", passwordHash: await hashPassword(DEMO_PASSWORDS.staff) } });

  // Current academic year started ~100 days ago; the previous one a year before that.
  const start = daysFromToday(-100);
  const y = start.getUTCFullYear();
  const prevStart = new Date(Date.UTC(y - 1, start.getUTCMonth(), start.getUTCDate()));
  const yearLabel = (n: number) => `${n}/${String((n + 1) % 100).padStart(2, "0")}`;
  const current = await prisma.academicYear.create({ data: { label: yearLabel(y), startYear: y, startDate: start, endDate: daysFromToday(264), isCurrent: true } });
  const previous = await prisma.academicYear.create({ data: { label: yearLabel(y - 1), startYear: y - 1, startDate: prevStart, endDate: daysFromToday(-101) } });

  const cs = await prisma.programme.create({ data: { code: "BSC-CS", name: "BSc Computer Science", durationYears: 3 } });
  const mba = await prisma.programme.create({ data: { code: "MBA", name: "Master of Business Administration", durationYears: 1 } });

  // Prices: BSc paid in 3 termly installments, MBA in 10 monthly installments.
  for (const yr of [previous, current]) {
    await upsertProgrammeFee({ programmeId: cs.id, academicYearId: yr.id, amount: "9250.00", installmentCount: 3 }, staff.id);
    await upsertProgrammeFee({ programmeId: mba.id, academicYearId: yr.id, amount: "12000.00", installmentCount: 10 }, staff.id);
  }

  const enrol = async (fullName: string, email: string, dob: string, programmeId: string, yearId = current.id) =>
    (await createStudent({ fullName, email, dateOfBirth: dob, programmeId, academicYearId: yearId, yearOfStudy: 1, status: "ENROLLED" }, staff.id)).student;

  // ── Students: one edge case each ──
  const ayesha = await enrol("Ayesha Rahman", "ayesha.rahman@student.example.edu", "2005-03-14", cs.id); //   paid up, resubmitted, grade changed after publish
  const daniel = await enrol("Daniel Okafor", "daniel.okafor@student.example.edu", "2004-11-02", cs.id); //    nothing paid → 60+ days overdue, results withheld, late work
  const priya = await enrol("Priya Nair", "priya.nair@student.example.edu", "2005-07-21", cs.id); //           scholarship, bounced payment reversed, mark exactly 40
  const tom = await enrol("Tom Fischer", "tom.fischer@student.example.edu", "2003-01-30", cs.id); //           deferred (medical)
  const lena = await enrol("Lena Kowalski", "lena.kowalski@student.example.edu", "2004-05-09", cs.id); //      withdrawn: future installments cancelled, still owes, mark 39
  const marcus = await enrol("Marcus Chen", "marcus.chen@student.example.edu", "1996-09-17", mba.id); //       monthly plan, 0–30 days overdue, draft grade
  const sofia = await enrol("Sofia Martins", "sofia.martins@student.example.edu", "1994-12-03", mba.id); //    31–60 days overdue, draft 70 (Distinction boundary)
  const james = await enrol("James Whitfield", "james.whitfield@student.example.edu", "1992-06-25", mba.id, previous.id); // last year's cohort: completed, in credit
  // Demo sign-in: replace each one-time enrolment password with the documented demo password (own salt each).
  for (const st of [ayesha, daniel, priya, tom, lena, marcus, sofia, james]) {
    await prisma.student.update({ where: { id: st.id }, data: { passwordHash: await hashPassword(DEMO_PASSWORDS.student) } });
  }

  // ── Fees & payments ──
  const instalments = async (studentId: string) =>
    prisma.installment.findMany({ where: { feeAssignment: { studentId } }, orderBy: [{ dueDate: "asc" }, { sequence: "asc" }] });
  const payInstalments = async (studentId: string, count: number, ref: string, method: "BANK_TRANSFER" | "CARD" = "BANK_TRANSFER") => {
    const list = (await instalments(studentId)).slice(0, count);
    for (const [i, inst] of list.entries()) {
      const paidOn = new Date(Math.min(inst.dueDate.getTime() - 2 * DAY, today.getTime()));
      await recordPayment(studentId, { amount: inst.amount.toFixed(2), receivedOn: iso(paidOn), reference: `${ref}-${i + 1}`, method }, staff.id);
    }
  };

  await payInstalments(ayesha.id, 1, "BT-AR"); //                          on time; next installment not due yet
  await assignFee(priya.id, { academicYearId: current.id, discount: "1250.00", discountReason: "Merit scholarship 2025 intake" }, staff.id);
  const [p1] = await instalments(priya.id);
  const bounced = await recordPayment(priya.id, { amount: p1.amount.toFixed(2), receivedOn: iso(daysFromToday(-99)), reference: "CHQ-100245", method: "CHEQUE" }, staff.id);
  await reversePayment(bounced.id, { reason: "Cheque returned unpaid by bank" }, staff.id);
  await recordPayment(priya.id, { amount: p1.amount.toFixed(2), receivedOn: iso(daysFromToday(-90)), reference: "CARD-55310", method: "CARD" }, staff.id);
  await payInstalments(tom.id, 1, "BT-TF");
  await recordPayment(lena.id, { amount: "1000.00", receivedOn: iso(daysFromToday(-95)), reference: "BT-LK-1" }, staff.id); // partial
  await payInstalments(marcus.id, 3, "BT-MC"); //                          4th monthly installment (~10 days ago) unpaid → 0–30
  await payInstalments(sofia.id, 2, "BT-SM"); //                           3rd (~40 days ago) unpaid → 31–60
  await payInstalments(james.id, 10, "BT-JW");
  // Credit the legitimate way (D-072: a payment can't exceed what's owed): paid in full, then a bursary lowered the fee.
  await assignFee(james.id, { academicYearId: previous.id, discount: "150.00", discountReason: "Alumni bursary awarded after payment; refund pending" }, staff.id);

  // ── Status changes (go through the lifecycle rules) ──
  await changeStatus(tom.id, { status: "DEFERRED", reason: "Medical deferral approved by Registry" }, staff.id);
  await changeStatus(lena.id, { status: "WITHDRAWN", reason: "Personal reasons" }, staff.id);
  await changeStatus(james.id, { status: "COMPLETED", reason: "Programme completed" }, staff.id);

  // ── Modules & assessments ──
  const cs101 = await prisma.module.create({ data: { code: "CS101", title: "Programming Fundamentals", programmeId: cs.id } });
  const cs102 = await prisma.module.create({ data: { code: "CS102", title: "Databases", programmeId: cs.id } });
  const mba501 = await prisma.module.create({ data: { code: "MBA501", title: "Strategic Management", programmeId: mba.id } });
  const mba502 = await prisma.module.create({ data: { code: "MBA502", title: "Corporate Finance", programmeId: mba.id } });
  const mk = (moduleId: string, title: string, deadline: Date, closesAt: Date | null, description: string) =>
    prisma.assessment.create({ data: { moduleId, title, description, deadline, closesAt, createdById: marker.id } });

  const algo = await mk(cs101.id, "Coursework 1: Algorithms report", at17(daysFromToday(-20)), at17(daysFromToday(-13)), "Analyse three sorting algorithms. 2,000 words.");
  const dbProject = await mk(cs102.id, "Database design project", at17(daysFromToday(-3)), at17(daysFromToday(4)), "ER model and normalised schema for a library system. Late work accepted until the cut-off.");
  await mk(cs102.id, "Normalisation essay", at17(daysFromToday(10)), at17(daysFromToday(17)), "1,500 words on 3NF vs BCNF.");
  const strategy = await mk(mba501.id, "Strategy case study", at17(daysFromToday(-15)), at17(daysFromToday(-8)), "Porter's five forces applied to a company of your choice.");
  await mk(mba502.id, "Financial analysis", at17(daysFromToday(7)), null, "Ratio analysis of two listed companies. No hard cut-off.");

  // ── Submissions (with history and lateness) ──
  const d = (days: number, hours = 12) => new Date(today.getTime() + days * DAY + hours * 3600e3);
  await seedSubmission(ayesha.id, algo.id, [{ at: d(-22), name: "algorithms-report.pdf" }]);
  await seedSubmission(ayesha.id, dbProject.id, [{ at: d(-6), name: "library-erd-draft.pdf" }, { at: d(-4), name: "library-erd-final.pdf" }]);
  await seedSubmission(daniel.id, algo.id, [{ at: d(-20, 21), name: "report-daniel.pdf" }]); //                late by 4 h
  await seedSubmission(daniel.id, dbProject.id, [{ at: d(-1), name: "db-project-daniel.pdf" }]); //            late, not graded yet
  await seedSubmission(priya.id, algo.id, [{ at: d(-21), name: "priya-algorithms.pdf" }]);
  await seedSubmission(lena.id, algo.id, [{ at: d(-25), name: "lena-cw1.pdf" }]);
  await seedSubmission(marcus.id, strategy.id, [{ at: d(-16), name: "strategy-case-marcus.pdf" }]);
  await seedSubmission(sofia.id, strategy.id, [{ at: d(-15, 10), name: "sofia-case-study.pdf" }]);

  // ── Grades & release (through the service: audit, optimistic lock, publish guard) ──
  const grade = (studentId: string, assessmentId: string, mark: number | null) =>
    saveGrade({ studentId, assessmentId, outcome: mark === null ? "NON_SUBMISSION" : "MARKED", mark: mark ?? undefined }, marker.id);

  const ayeshaGrade = await grade(ayesha.id, algo.id, 68);
  await grade(daniel.id, algo.id, 58);
  await grade(priya.id, algo.id, 40); //                                    Pass boundary
  await grade(lena.id, algo.id, 39); //                                     Fail boundary
  await grade(marcus.id, strategy.id, 60); //                               Merit boundary (left as draft)
  await grade(sofia.id, strategy.id, 70); //                                Distinction boundary (left as draft)

  await releaseResults(ayesha.id, { action: "publish" }, staff.id);
  await saveGrade({ studentId: ayesha.id, assessmentId: algo.id, outcome: "MARKED", mark: 72, version: ayeshaGrade.version, reason: "Second marking moderation raised the mark" }, marker.id);
  await releaseResults(priya.id, { action: "publish" }, staff.id);
  await releaseResults(daniel.id, { action: "withhold", reason: "FEES_OUTSTANDING", note: "Release once the first installment is paid" }, staff.id);
  await releaseResults(lena.id, { action: "publish", confirmOverdue: true }, staff.id); // overdue, but staff confirmed publishing

  const counts = {
    students: await prisma.student.count(),
    payments: await prisma.payment.count(),
    submissions: await prisma.submission.count(),
    grades: await prisma.grade.count(),
    auditRows: await prisma.auditLog.count(),
  };
  console.log(`Seeded ${current.label} (+ ${previous.label}):`, counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
