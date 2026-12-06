import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { gradeSchema, saveGrade } from "@/server/results";

/** Create or update one grade. Updates send the version they loaded (optimistic lock: 409 if stale). */
export const PUT = handle(async (req: Request) => {
  const staff = await requireStaff();
  const input = gradeSchema.parse(await readJson(req));
  return ok(await saveGrade(input, staff.id));
});
