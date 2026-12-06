import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { assessmentSchema, createAssessment, listAssessmentsForStaff } from "@/server/assessments";

export const GET = handle(async () => {
  await requireStaff();
  return ok(await listAssessmentsForStaff());
});

export const POST = handle(async (req: Request) => {
  const staff = await requireStaff();
  const input = assessmentSchema.parse(await readJson(req));
  return ok(await createAssessment(input, staff.id), 201);
});
