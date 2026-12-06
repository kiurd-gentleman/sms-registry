import { z } from "zod";
import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { rejectProposal } from "@/server/ai/proposals";

const schema = z.object({ reason: z.string().trim().max(500).optional() });

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/ai/proposals/[id]/reject">) => {
  const staff = await requireStaff();
  return ok(await rejectProposal((await ctx.params).id, schema.parse(await readJson(req)), staff.id));
});
