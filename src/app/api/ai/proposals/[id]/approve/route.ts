import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { approveProposal, decisionSchema } from "@/server/ai/proposals";

/** Runs the suggested change through the normal server function, as this staff member. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/ai/proposals/[id]/approve">) => {
  const staff = await requireStaff();
  return ok(await approveProposal((await ctx.params).id, decisionSchema.parse(await readJson(req)), staff.id));
});
