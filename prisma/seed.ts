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
  const payInstalments = async (studentId: string, count: number, ref: string, method: "BANK_TRANSFER" | "CARD" | "SPONSOR" = "BANK_TRANSFER") => {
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

  // ── A realistic cohort around the edge cases (D-158) ──────────────────────────────────────────────
  // 25 more (fictional) students so lists, dashboards and totals look like a working registry: most pay on time,
  // some are a little behind, a few are badly overdue; scholarships, a bounced cheque, withdrawals, a deferral,
  // last year's graduates (one still owing), and marks across every band, mostly published, a few still to decide.
  // Same service layer as above, so every rule (fee plan, overpayment cap, status lifecycle, publish guard) applies.
  const ds = await prisma.programme.create({ data: { code: "MSC-DS", name: "MSc Data Science", durationYears: 1 } });
  for (const yr of [previous, current]) {
    await upsertProgrammeFee({ programmeId: ds.id, academicYearId: yr.id, amount: "14500.00", installmentCount: 4 }, staff.id);
  }

  const cohort: Record<string, { id: string }> = {};
  const people: [key: string, name: string, dob: string, programmeId: string, yearId?: number][] = [
    // BSc Computer Science, this year
    ["oliver", "Oliver Bennett", "2005-02-11", cs.id], ["amara", "Amara Okonkwo", "2005-08-29", cs.id],
    ["ethan", "Ethan Walsh", "2004-12-05", cs.id], ["hannah", "Hannah Lee", "2005-04-18", cs.id],
    ["mohammed", "Mohammed Al-Farsi", "2005-01-23", cs.id], ["grace", "Grace Thompson", "2004-10-07", cs.id],
    ["lucas", "Lucas Moreau", "2005-06-30", cs.id], ["isabella", "Isabella Romano", "2005-09-14", cs.id],
    ["kwame", "Kwame Mensah", "2004-03-02", cs.id], ["chloe", "Chloe Dubois", "2005-11-19", cs.id],
    // MBA, this year
    ["rachel", "Rachel Goldberg", "1993-05-21", mba.id], ["arjun", "Arjun Mehta", "1991-09-08", mba.id],
    ["fatima", "Fatima Zahra", "1995-02-14", mba.id], ["jonas", "Jonas Berg", "1990-07-26", mba.id],
    ["emily", "Emily Carter", "1994-11-03", mba.id], ["santiago", "Santiago Ruiz", "1992-01-17", mba.id],
    // MSc Data Science, this year
    ["meilin", "Mei Lin Tan", "1998-04-09", ds.id], ["noah", "Noah Schmidt", "1997-12-22", ds.id],
    ["aisha", "Aisha Bello", "1999-06-15", ds.id], ["liam", "Liam O'Connor", "1996-08-01", ds.id],
    ["zara", "Zara Hussain", "1998-10-28", ds.id], ["viktor", "Viktor Petrov", "1995-03-12", ds.id],
    // MBA, last year's cohort (all completed)
    ["charlotte", "Charlotte Hughes", "1990-02-27", mba.id, previous.id], ["benjamin", "Benjamin Adeyemi", "1989-07-13", mba.id, previous.id],
    ["sophie", "Sophie Laurent", "1991-12-09", mba.id, previous.id],
  ];
  for (const [key, name, dob, programmeId, yearId] of people) {
    const email = `${name.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".")}@student.example.edu`;
    const st = await enrol(name, email, dob, programmeId, yearId);
    await prisma.student.update({ where: { id: st.id }, data: { passwordHash: await hashPassword(DEMO_PASSWORDS.student) } });
    cohort[key] = st;
  }
  const c = (key: string) => cohort[key].id;

  // Fees. CS: 3 installments (1st ~100 days ago, 2nd in ~3 weeks). MBA: 10 monthly (4 due so far).
  // MSc DS: 4 quarterly (1st ~100 days ago, 2nd ~9 days ago). Discounts are set before any payment.
  await assignFee(c("mohammed"), { academicYearId: current.id, discount: "2000.00", discountReason: "Widening participation bursary" }, staff.id);
  await assignFee(c("zara"), { academicYearId: current.id, discount: "1500.00", discountReason: "Industry sponsorship (partner employer)" }, staff.id);
  for (const k of ["oliver", "amara", "hannah", "mohammed", "isabella", "kwame", "chloe"]) await payInstalments(c(k), 1, `BT-${k.toUpperCase()}`, k === "amara" || k === "kwame" ? "CARD" : "BANK_TRANSFER");
  const [ethan1] = await instalments(c("ethan"));
  const ethanCheque = await recordPayment(c("ethan"), { amount: ethan1.amount.toFixed(2), receivedOn: iso(daysFromToday(-98)), reference: "CHQ-200871", method: "CHEQUE" }, staff.id);
  await reversePayment(ethanCheque.id, { reason: "Cheque returned: account closed" }, staff.id);
  await recordPayment(c("ethan"), { amount: ethan1.amount.toFixed(2), receivedOn: iso(daysFromToday(-92)), reference: "BT-ETHAN-1", method: "BANK_TRANSFER" }, staff.id);
  await recordPayment(c("lucas"), { amount: "1500.00", receivedOn: iso(daysFromToday(-95)), reference: "BT-LUCAS-1", method: "BANK_TRANSFER" }, staff.id); // part of the 1st → overdue
  // grace: nothing paid → 60+ days overdue
  for (const k of ["rachel", "arjun", "emily"]) await payInstalments(c(k), 4, `BT-${k.toUpperCase()}`); //   up to date
  await payInstalments(c("fatima"), 3, "BT-FATIMA"); //                                                      4th (~9 days ago) unpaid → 0–30
  await payInstalments(c("santiago"), 2, "BT-SANTIAGO", "CARD"); //                                          3rd (~39 days ago) unpaid → 31–60
  await payInstalments(c("jonas"), 1, "BT-JONAS"); //                                                        2nd (~70 days ago) unpaid → 60+
  for (const k of ["meilin", "noah", "liam"]) await payInstalments(c(k), 2, `BT-${k.toUpperCase()}`); //     up to date
  await payInstalments(c("zara"), 2, "SP-ZARA", "SPONSOR"); //                                               paid by the sponsor
  await payInstalments(c("aisha"), 1, "BT-AISHA"); //                                                        2nd (~9 days ago) unpaid → 0–30
  await payInstalments(c("viktor"), 1, "BT-VIKTOR"); //                                                      2nd unpaid, then withdrew
  await payInstalments(c("charlotte"), 10, "BT-CHARLOTTE");
  await payInstalments(c("benjamin"), 10, "BT-BENJAMIN", "CARD");
  await payInstalments(c("sophie"), 8, "BT-SOPHIE"); //                                                      completed but 2 installments still owed

  // Modules and assessments for the new programme.
  const ds501 = await prisma.module.create({ data: { code: "DS501", title: "Machine Learning", programmeId: ds.id } });
  const ds502 = await prisma.module.create({ data: { code: "DS502", title: "Statistical Methods", programmeId: ds.id } });
  const mlProposal = await mk(ds501.id, "ML project proposal", at17(daysFromToday(-12)), at17(daysFromToday(-5)), "Problem, dataset and evaluation plan for your ML project. 1,500 words.");
  await mk(ds502.id, "Regression coursework", at17(daysFromToday(14)), at17(daysFromToday(21)), "Fit and critique linear and logistic models on the provided data.");
  const finance = await prisma.assessment.findFirstOrThrow({ where: { title: "Financial analysis" } });

  // Submissions: mostly on time, a few late, some resubmitted; early hand-ins for work not yet due.
  const sub = (k: string, assessmentId: string, uploads: [days: number, hours: number, file: string][]) =>
    seedSubmission(c(k), assessmentId, uploads.map(([days, hours, name]) => ({ at: d(days, hours), name })));
  for (const [k, days] of [["oliver", -22], ["amara", -24], ["ethan", -21], ["hannah", -23], ["mohammed", -21], ["grace", -20], ["lucas", -26], ["kwame", -27]] as const) {
    await sub(k, algo.id, [[days, 10, `${k}-algorithms-report.pdf`]]);
  }
  await sub("oliver", dbProject.id, [[-4, 15, "oliver-library-schema.pdf"]]);
  await sub("amara", dbProject.id, [[-7, 11, "amara-erd-v1.pdf"], [-4, 9, "amara-erd-final.pdf"]]);
  await sub("ethan", dbProject.id, [[-2, 20, "ethan-db-project.pdf"]]); //                                    late (deadline 3 days ago)
  await sub("hannah", dbProject.id, [[-5, 14, "hannah-db-design.pdf"]]);
  for (const [k, days] of [["rachel", -17], ["arjun", -16], ["fatima", -18], ["jonas", -15], ["emily", -16]] as const) {
    await sub(k, strategy.id, [[days, 11, `${k}-strategy-case.pdf`]]);
  }
  await sub("santiago", strategy.id, [[-14, 9, "santiago-case-study.pdf"]]); //                               late by a day
  await sub("rachel", finance.id, [[-1, 16, "rachel-ratio-analysis.pdf"]]); //                                 early, before the deadline
  await sub("arjun", finance.id, [[-2, 13, "arjun-financial-analysis-draft.pdf"], [-1, 9, "arjun-financial-analysis.pdf"]]);
  for (const [k, days] of [["meilin", -14], ["noah", -13], ["aisha", -12], ["liam", -15], ["zara", -16]] as const) {
    await sub(k, mlProposal.id, [[days, 12, `${k}-ml-proposal.pdf`]]);
  }

  // Grades across every band, then release decisions (publish guard: overdue fees need a confirm or a withhold).
  for (const [k, a, mark] of [
    ["oliver", algo.id, 64], ["amara", algo.id, 75], ["ethan", algo.id, 52], ["hannah", algo.id, 81], ["mohammed", algo.id, 47],
    ["grace", algo.id, 55], ["lucas", algo.id, 61], ["isabella", algo.id, null], ["kwame", algo.id, 44],
    ["rachel", strategy.id, 66], ["arjun", strategy.id, 73], ["fatima", strategy.id, 58], ["jonas", strategy.id, 49], ["emily", strategy.id, 35], ["santiago", strategy.id, 62],
    ["meilin", mlProposal.id, 78], ["noah", mlProposal.id, 69], ["aisha", mlProposal.id, 57], ["liam", mlProposal.id, 71], ["zara", mlProposal.id, 88], ["viktor", mlProposal.id, null],
  ] as const) {
    await grade(c(k), a, mark);
  }
  for (const k of ["oliver", "amara", "ethan", "hannah", "mohammed", "isabella", "kwame", "rachel", "arjun", "emily", "meilin", "noah", "zara"]) {
    await releaseResults(c(k), { action: "publish" }, staff.id);
  }
  await releaseResults(c("lucas"), { action: "publish", confirmOverdue: true }, staff.id); //                   part-paid; staff chose to publish
  await releaseResults(c("santiago"), { action: "publish", confirmOverdue: true }, staff.id);
  await releaseResults(c("grace"), { action: "withhold", reason: "FEES_OUTSTANDING", note: "Release when the first installment is paid" }, staff.id);
  await releaseResults(c("jonas"), { action: "withhold", reason: "FEES_OUTSTANDING" }, staff.id);
  await releaseResults(c("liam"), { action: "withhold", reason: "ACADEMIC_MISCONDUCT", note: "Similarity report under review by the module leader" }, staff.id);
  // fatima, aisha, viktor: left as drafts ("To decide"). Newer work marked but not yet released:
  await grade(c("amara"), dbProject.id, 68);
  await grade(c("hannah"), dbProject.id, 77);

  // Status changes last, so earlier work and payments happened while they were enrolled.
  await changeStatus(c("kwame"), { status: "WITHDRAWN", reason: "Transferred to another university" }, staff.id);
  await changeStatus(c("viktor"), { status: "WITHDRAWN", reason: "Moved abroad for work" }, staff.id);
  await changeStatus(c("chloe"), { status: "DEFERRED", reason: "Family circumstances: returning next September" }, staff.id);
  for (const k of ["charlotte", "benjamin", "sophie"]) await changeStatus(c(k), { status: "COMPLETED", reason: "Programme completed" }, staff.id);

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
