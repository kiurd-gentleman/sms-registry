import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { listAssessmentsForStudent } from "@/server/assessments";

export const GET = handle(async () => {
  const student = await requireStudent();
  return ok((await listAssessmentsForStudent(student.id)).assessments);
});
