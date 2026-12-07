import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireSession } from "@/lib/session";
import { changeStaffPassword, changeStudentPassword, passwordSchema } from "@/server/profile";

/** Change your own password; needs the current one. Staff (D-119) and students (D-122). */
export const POST = handle(async (req: Request) => {
  const s = await requireSession();
  const input = passwordSchema.parse(await readJson(req));
  return ok(s.role === "staff" ? await changeStaffPassword(s.staff.id, input) : await changeStudentPassword(s.student.id, input));
});
