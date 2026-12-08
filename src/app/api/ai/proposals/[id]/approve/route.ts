import { handle } from "@/lib/errors";
import { requireStaff } from "@/lib/session";
import { approveProposal } from "@/server/ai/proposals";

/** Always refused (D-162): the AI assistant is look-only, so a suggested change can't be approved. 403 AI_READ_ONLY. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/ai/proposals/[id]/approve">) => {
  await requireStaff();
  return approveProposal((await ctx.params).id);
});
