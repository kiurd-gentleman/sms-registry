import { prisma } from "@/lib/db";
import { overdueReport } from "./fees";

/** The Registry "Today" view: things that need action, not vanity charts. */
export async function registryDashboard() {
  const now = new Date();
  const in14 = new Date(now.getTime() + 14 * 864e5);
  const [byStatus, overdue, lateUngraded, drafts, upcoming, enrolledByProgramme] = await Promise.all([
    prisma.student.groupBy({ by: ["status"], _count: { _all: true } }),
    overdueReport(),
    prisma.$queryRaw<{ submission_id: string; student_id: string; student_number: string; full_name: string; assessment_id: string; title: string; deadline: Date; last_submitted_at: Date }[]>`
      SELECT s.id AS submission_id, st.id AS student_id, st.student_number, st.full_name, a.id AS assessment_id, a.title, a.deadline, s.last_submitted_at
      FROM submissions s
      JOIN assessments a ON a.id = s.assessment_id
      JOIN students st ON st.id = s.student_id
      LEFT JOIN grades g ON g.student_id = s.student_id AND g.assessment_id = s.assessment_id
      WHERE s.last_submitted_at > a.deadline AND g.id IS NULL
      ORDER BY s.last_submitted_at`,
    prisma.grade.groupBy({ by: ["studentId"], where: { resultStatus: "DRAFT" }, _count: { _all: true } }),
    prisma.assessment.findMany({
      where: { deadline: { gte: now, lte: in14 } },
      include: { module: true, _count: { select: { submissions: true } } },
      orderBy: { deadline: "asc" },
    }),
    // D-103: "x of y handed in" on upcoming deadlines; y = students enrolled on the module's programme.
    prisma.student.groupBy({ by: ["programmeId"], where: { status: "ENROLLED" }, _count: { _all: true } }),
  ]);
  const expected = new Map(enrolledByProgramme.map((r) => [r.programmeId, r._count._all]));
  const counts = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Record<string, number>;
  return {
    counts: { ENROLLED: counts.ENROLLED ?? 0, DEFERRED: counts.DEFERRED ?? 0, WITHDRAWN: counts.WITHDRAWN ?? 0, COMPLETED: counts.COMPLETED ?? 0 },
    overdue,
    lateUngraded,
    readyToPublish: { students: drafts.length, grades: drafts.reduce((a, d) => a + d._count._all, 0) },
    upcoming: upcoming.map((a) => ({ ...a, expected: expected.get(a.module.programmeId) ?? 0 })),
  };
}
