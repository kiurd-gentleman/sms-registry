import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { gradebook } from "@/server/results";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/assessments/[id]/gradebook">) => {
  await requireStaff();
  return ok(await gradebook((await ctx.params).id));
});
