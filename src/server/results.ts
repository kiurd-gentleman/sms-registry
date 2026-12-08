import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { isLate } from "./assessments";
import { hasOverdueFees, overdueReport } from "./fees";

/** UI mirror of the SQL classify() function (the database is the source of truth for stored results). */
export function classify(mark: number | null, outcome: "MARKED" | "NON_SUBMISSION" = "MARKED") {
  if (outcome === "NON_SUBMISSION" || mark === null || mark < 40) return "Fail";
  if (mark >= 70) return "Distinction";
  if (mark >= 60) return "Merit";
  return "Pass";
}

// ───────── Gradebook for one assessment ─────────

export async function gradebook(assessmentId: string) {
  const assessment = await prisma.assessment.findUnique({ where: { id: assessmentId }, include: { module: { include: { programme: true } } } });
  if (!assessment) throw notFound("Assessment");
  const students = await prisma.student.findMany({
    where: {
      programmeId: assessment.module.programmeId,
      // Everyone currently enrolled, plus anyone who already has work or a grade here.
      OR: [{ status: "ENROLLED" }, { submissions: { some: { assessmentId } } }, { grades: { some: { assessmentId } } }],
    },
    include: {
      submissions: { where: { assessmentId }, include: { versions: { orderBy: { versionNumber: "desc" } } } },
      grades: { where: { assessmentId } },
    },
    orderBy: { studentNumber: "asc" },
  });
  return {
    assessment,
    rows: students.map((s) => {
      const sub = s.submissions[0] ?? null;
      const latest = sub?.versions[0] ?? null;
      return {
        student: { id: s.id, studentNumber: s.studentNumber, fullName: s.fullName, status: s.status },
        submission: sub && latest
          ? { versions: sub.versions.length, latest, late: isLate(latest.submittedAt, assessment.deadline), lateByMs: latest.submittedAt.getTime() - assessment.deadline.getTime() }
          : null,
        grade: s.grades[0] ?? null,
      };
    }),
  };
}

// ───────── Grade entry (optimistic lock) ─────────

export const gradeSchema = z
  .object({
    studentId: z.uuid(),
    assessmentId: z.uuid(),
    outcome: z.enum(["MARKED", "NON_SUBMISSION"]),
    mark: z.coerce.number().int("Whole marks only.").min(0, "0 to 100.").max(100, "0 to 100.").optional(),
    version: z.coerce.number().int().positive().optional(), // required when updating an existing grade
    reason: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.outcome === "NON_SUBMISSION" || v.mark !== undefined, { message: "Enter a mark from 0 to 100.", path: ["mark"] });

export async function saveGrade(input: z.infer<typeof gradeSchema>, actorId: string) {
  const mark = input.outcome === "NON_SUBMISSION" ? null : input.mark!;
  return prisma.$transaction(async (tx) => {
    const student = await tx.student.findUnique({ where: { id: input.studentId } });
    const assessment = await tx.assessment.findUnique({ where: { id: input.assessmentId }, include: { module: true } });
    if (!student || !assessment) throw notFound("Student or assessment");
    if (assessment.module.programmeId !== student.programmeId) throw new AppError(400, "INVALID", "This student isn't on the assessment's programme.");

    const existing = await tx.grade.findUnique({ where: { studentId_assessmentId: { studentId: input.studentId, assessmentId: input.assessmentId } } });
    if (!existing) {
      const g = await tx.grade.create({ data: { studentId: input.studentId, assessmentId: input.assessmentId, outcome: input.outcome, mark, markedById: actorId } });
      await audit(tx, { actorType: "STAFF", actorId, entityType: "Grade", entityId: g.id, action: "grade.entered", after: { outcome: g.outcome, mark } });
      return g;
    }

    if (existing.outcome === input.outcome && existing.mark === mark) return existing; // nothing changed
    if (input.version === undefined) throw new AppError(400, "VALIDATION", "Missing grade version; reload and try again.");
    const changedAfterPublish = existing.resultStatus === "PUBLISHED";
    if (changedAfterPublish && !input.reason) {
      throw new AppError(400, "REASON_REQUIRED", "This result is already published. Give a reason for the change.", { reason: "Required after publication." });
    }

    // Optimistic lock: only update if nobody else saved since this page loaded.
    const r = await tx.grade.updateMany({
      where: { id: existing.id, version: input.version },
      data: { outcome: input.outcome, mark, markedById: actorId, markedAt: new Date(), version: { increment: 1 } },
    });
    if (r.count === 0) {
      throw new AppError(409, "STALE", "Someone else changed this grade since you opened the page. Reload to see their change.");
    }
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Grade", entityId: existing.id,
      action: changedAfterPublish ? "grade.updated_after_publish" : "grade.updated",
      reason: input.reason, before: { outcome: existing.outcome, mark: existing.mark }, after: { outcome: input.outcome, mark },
    });
    return tx.grade.findUniqueOrThrow({ where: { id: existing.id } });
  });
}

// ───────── Publish / withhold per student ─────────

export const releaseSchema = z
  .object({
    action: z.enum(["publish", "withhold"]),
    reason: z.enum(["FEES_OUTSTANDING", "ACADEMIC_MISCONDUCT", "MITIGATING_CIRCUMSTANCES", "ADMINISTRATIVE", "OTHER"]).optional(),
    note: z.string().trim().max(500).optional(),
    confirmOverdue: z.boolean().optional(),
  })
  .refine((v) => v.action === "publish" || v.reason, { message: "Choose why the results are withheld.", path: ["reason"] });

export async function releaseResults(studentId: string, input: z.infer<typeof releaseSchema>, actorId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw notFound("Student");

  // Guard, not automation: warn before publishing to a student with overdue fees; staff decide.
  if (input.action === "publish" && !input.confirmOverdue && (await hasOverdueFees(studentId))) {
    throw new AppError(409, "OVERDUE_FEES", "This student has overdue fees. Withhold results (reason: fees outstanding), or confirm to publish anyway.");
  }
  return prisma.$transaction(async (tx) => {
    const from = input.action === "publish" ? (["DRAFT", "WITHHELD"] as const) : (["DRAFT", "PUBLISHED"] as const);
    const grades = await tx.grade.findMany({ where: { studentId, resultStatus: { in: [...from] } } });
    if (!grades.length) throw new AppError(400, "NOTHING_TO_RELEASE", input.action === "publish" ? "There are no unpublished results for this student." : "There are no results to withhold.");
    const now = new Date();
    await tx.grade.updateMany({
      where: { id: { in: grades.map((g) => g.id) } },
      data:
        input.action === "publish"
          ? { resultStatus: "PUBLISHED", resultStatusAt: now, resultStatusById: actorId, withheldReason: null, withheldNote: null }
          : { resultStatus: "WITHHELD", resultStatusAt: now, resultStatusById: actorId, withheldReason: input.reason!, withheldNote: input.note || null },
    });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Student", entityId: studentId,
      action: input.action === "publish" ? "results.published" : "results.withheld",
      reason: input.action === "withhold" ? `${input.reason}${input.note ? `: ${input.note}` : ""}` : input.confirmOverdue ? "Published despite overdue fees (confirmed)" : undefined,
      after: { grades: grades.length },
    });
    return { count: grades.length };
  });
}

/** Staff overview: one row per student who has any grade. */
export async function resultsOverview() {
  const [students, overdue] = await Promise.all([
    prisma.student.findMany({
      where: { grades: { some: {} } },
      include: { programme: { select: { code: true } }, grades: { select: { resultStatus: true, withheldReason: true } } },
      orderBy: { studentNumber: "asc" },
    }),
    overdueReport(),
  ]);
  const overdueIds = new Set(overdue.students.map((s) => s.student_id));
  return students.map((s) => ({
    id: s.id, studentNumber: s.studentNumber, fullName: s.fullName, programme: s.programme.code, status: s.status,
    programmeId: s.programmeId, academicYearId: s.academicYearId,
    draft: s.grades.filter((g) => g.resultStatus === "DRAFT").length,
    published: s.grades.filter((g) => g.resultStatus === "PUBLISHED").length,
    withheld: s.grades.filter((g) => g.resultStatus === "WITHHELD").length,
    withheldReason: s.grades.find((g) => g.withheldReason)?.withheldReason ?? null,
    overdueFees: overdueIds.has(s.id),
  }));
}

/** Student marksheet: read ONLY from the view, which contains no draft rows and hides withheld marks. */
export async function studentMarksheet(studentId: string) {
  return prisma.$queryRaw<
    { assessment_id: string; title: string; module_code: string; module_title: string; result_status: "PUBLISHED" | "WITHHELD"; mark: number | null; classification: string | null; released_at: Date | null }[]
  >`
    SELECT m.assessment_id, a.title, mo.code AS module_code, mo.title AS module_title,
           m.result_status::text AS result_status, m.mark, m.classification, m.released_at
    FROM v_student_marksheet m
    JOIN assessments a ON a.id = m.assessment_id
    JOIN modules mo ON mo.id = a.module_id
    WHERE m.student_id = ${studentId}::uuid
    ORDER BY mo.code, a.deadline`;
}
