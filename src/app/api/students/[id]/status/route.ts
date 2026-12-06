import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { changeStatus, changeStatusSchema } from "@/server/students";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/students/[id]/status">) => {
  const staff = await requireStaff();
  const input = changeStatusSchema.parse(await readJson(req));
  return ok(await changeStatus((await ctx.params).id, input, staff.id));
});
