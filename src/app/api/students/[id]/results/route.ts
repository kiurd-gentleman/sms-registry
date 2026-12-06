import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { releaseResults, releaseSchema } from "@/server/results";

/** Publish or withhold all of a student's results. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/students/[id]/results">) => {
  const staff = await requireStaff();
  const input = releaseSchema.parse(await readJson(req));
  return ok(await releaseResults((await ctx.params).id, input, staff.id));
});
