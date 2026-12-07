import { prisma } from "@/lib/db";
import { getStudentAccount } from "@/server/fees";
import { classify } from "@/server/results";
import { getStudent } from "@/server/students";

/** Plain-English names for audit actions shown on the student report timeline (D-110). Unknown ones fall back to the raw name. */
const ACTION_TEXT: Record<string, string> = {
  "student.enrolled": "Enrolled",
  "student.updated": "Details updated",
  "student.status_changed": "Enrolment status changed",
  "fee.assigned": "Fee charged",
  "fee.repriced": "Fee re-priced",
  "payment.recorded": "Payment recorded",
  "payment.reversed": "Payment reversed",
  "grade.entered": "Mark entered",
  "grade.updated": "Mark changed",
  "grade.updated_after_publish": "Mark changed after publishing",
  "results.published": "Result published",
  "results.withheld": "Result withheld",
  "student.password_changed": "Password changed by the student",
};
export const actionText = (a: string) => ACTION_TEXT[a] ?? a.replace(/[._]/g, " ");

/**
 * Everything about one student for the staff report (D-110), read-only. Same sources as the student record page:
 * `getStudentAccount` for money, the gradebook rule for which assessments apply, the audit log for the timeline.
 */
export async function studentReport(id: string) {
  const student = await getStudent(id);
  const [account, grades, assessments] = await Promise.all([
    getStudentAccount(id),
    prisma.grade.findMany({ where: { studentId: id }, include: { markedBy: { select: { name: true } } } }),
    prisma.assessment.findMany({
      where: {
        OR: [
          ...(student.status === "ENROLLED" ? [{ module: { programmeId: student.programmeId } }] : []),
          { submissions: { some: { studentId: id } } },
          { grades: { some: { studentId: id } } },
        ],
      },
      include: { module: true, submissions: { where: { studentId: id }, include: { versions: { orderBy: { versionNumber: "desc" } } } } },
      orderBy: [{ module: { code: "asc" } }, { deadline: "asc" }],
    }),
  ]);
  const relatedIds = [id, ...account.payments.map((p) => p.id), ...grades.map((g) => g.id), ...account.schedule.map((a) => a.id)];
  const log = await prisma.auditLog.findMany({ where: { entityId: { in: relatedIds } }, orderBy: { occurredAt: "desc" }, take: 100 });
  const actorIds = [...new Set(log.filter((l) => l.actorType === "STAFF" && l.actorId).map((l) => l.actorId!))];
  const staffNames = new Map((await prisma.staffUser.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const timeline = log.map((l) => ({ id: l.id.toString(), at: l.occurredAt, what: actionText(l.action), reason: l.reason, by: l.actorType === "STAFF" ? (staffNames.get(l.actorId ?? "") ?? "Staff") : l.actorType === "STUDENT" ? "Student" : "System" }));

  const gradeBy = new Map(grades.map((g) => [g.assessmentId, g]));
  const now = new Date();
  const work = assessments.map((a) => {
    const sub = a.submissions[0] ?? null;
    const latest = sub?.versions[0] ?? null;
    const g = gradeBy.get(a.id) ?? null;
    return {
      id: a.id, title: a.title, module: a.module, deadline: a.deadline, closesAt: a.closesAt,
      versions: sub?.versions.length ?? 0, latest,
      late: latest ? latest.submittedAt > a.deadline : false,
      missing: !latest && now > a.deadline,
      grade: g && { mark: g.mark, outcome: g.outcome, band: g.outcome === "MARKED" && g.mark == null ? null : classify(g.mark, g.outcome), status: g.resultStatus, statusAt: g.resultStatusAt, withheldReason: g.withheldReason, withheldNote: g.withheldNote, markedBy: g.markedBy.name, markedAt: g.markedAt },
    };
  });

  // Modules group the coursework section; averages use published marks only (what the student sees).
  const modules = [...new Map(work.map((w) => [w.module.id, w.module])).values()].map((m) => {
    const items = work.filter((w) => w.module.id === m.id);
    const pub = items.filter((w) => w.grade?.status === "PUBLISHED" && w.grade.mark != null).map((w) => w.grade!.mark!);
    return { ...m, items, average: pub.length ? pub.reduce((a, b) => a + b, 0) / pub.length : null };
  });
  const published = work.filter((w) => w.grade?.status === "PUBLISHED" && w.grade.mark != null).map((w) => w.grade!.mark!);
  const stats = {
    assessments: work.length,
    handedIn: work.filter((w) => w.latest).length,
    late: work.filter((w) => w.late).length,
    missing: work.filter((w) => w.missing).length,
    marked: work.filter((w) => w.grade).length,
    published: published.length,
    average: published.length ? published.reduce((a, b) => a + b, 0) / published.length : null,
  };
  return { student, account, modules, stats, timeline };
}
