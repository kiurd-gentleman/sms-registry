import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { getTask } from "@/server/ai/queries";

/** One task with its steps and suggested changes. Any staff member can open it (decisions are shared). */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/ai/runs/[id]">) => {
  await requireStaff();
  return ok(await getTask((await ctx.params).id));
});
