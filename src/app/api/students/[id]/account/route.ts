import { forbidden, handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireSession } from "@/lib/session";
import { getStudentAccount } from "@/server/fees";

/** Balance and schedule. Staff see anyone's; a student only their own. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/students/[id]/account">) => {
  const { id } = await ctx.params;
  const s = await requireSession();
  if (s.role === "student" && s.student.id !== id) throw forbidden();
  return ok(await getStudentAccount(id));
});
