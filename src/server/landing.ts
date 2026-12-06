import { prisma } from "@/lib/db";
import { getStudentAccount } from "./fees";
import { studentMarksheet } from "./results";

/**
 * Live data for the landing page's record card: the student holding the highest published mark,
 * their current-year installments and that result. Read through the same services as the app,
 * so the card shows exactly what the Registry would see. Returns null if the DB isn't set up.
 */
export async function landingRecord() {
  try {
    const top = await prisma.grade.findFirst({
      where: { resultStatus: "PUBLISHED", mark: { not: null } },
      orderBy: [{ mark: "desc" }, { student: { studentNumber: "asc" } }],
      select: { studentId: true },
    });
    if (!top) return null;

    const [student, account, marksheet] = await Promise.all([
      prisma.student.findUniqueOrThrow({
        where: { id: top.studentId },
        include: { programme: true, academicYear: true },
      }),
      getStudentAccount(top.studentId),
      studentMarksheet(top.studentId),
    ]);
    const result = marksheet.find((r) => r.result_status === "PUBLISHED" && r.mark !== null) ?? null;
    const current = account.schedule.at(-1) ?? null;
    return { student, totals: account.totals, current, result };
  } catch {
    return null;
  }
}
