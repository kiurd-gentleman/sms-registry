import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { studentMarksheet } from "@/server/results";

/** The student's own released results only (read from v_student_marksheet: no drafts exist there). */
export const GET = handle(async () => {
  const student = await requireStudent();
  return ok(await studentMarksheet(student.id));
});
