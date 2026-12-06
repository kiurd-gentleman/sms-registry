import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { createModule, moduleSchema } from "@/server/programmes";

/** Add a module to this programme (D-065). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/programmes/[id]/modules">) => {
  const staff = await requireStaff();
  const input = moduleSchema.parse(await readJson(req));
  return ok(await createModule((await ctx.params).id, input, staff.id), 201);
});
