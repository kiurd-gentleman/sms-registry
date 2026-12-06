import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { deleteModule, moduleSchema, updateModule } from "@/server/programmes";

/** Edit a module's code or title (D-065). */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/modules/[id]">) => {
  const staff = await requireStaff();
  const input = moduleSchema.parse(await readJson(req));
  return ok(await updateModule((await ctx.params).id, input, staff.id));
});

/** Delete a module with no assessments; 409 IN_USE otherwise (D-065). */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/modules/[id]">) => {
  const staff = await requireStaff();
  return ok(await deleteModule((await ctx.params).id, staff.id));
});
