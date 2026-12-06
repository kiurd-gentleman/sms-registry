import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { getStudent, updateStudent, updateStudentSchema } from "@/server/students";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/students/[id]">) => {
  await requireStaff();
  return ok(await getStudent((await ctx.params).id));
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/students/[id]">) => {
  const staff = await requireStaff();
  const input = updateStudentSchema.parse(await readJson(req));
  return ok(await updateStudent((await ctx.params).id, input, staff.id));
});
