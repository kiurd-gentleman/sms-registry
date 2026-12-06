import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { deleteProgramme, programmeSchema, updateProgramme } from "@/server/programmes";

/** Edit a programme's name, code or length (D-063). */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/programmes/[id]">) => {
  const staff = await requireStaff();
  const input = programmeSchema.parse(await readJson(req));
  return ok(await updateProgramme((await ctx.params).id, input, staff.id));
});

/** Delete an unused programme (no students, no modules); 409 IN_USE otherwise (D-063). */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/programmes/[id]">) => {
  const staff = await requireStaff();
  return ok(await deleteProgramme((await ctx.params).id, staff.id));
});
