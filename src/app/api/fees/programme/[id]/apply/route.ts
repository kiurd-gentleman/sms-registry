import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { applyPriceToStudents } from "@/server/fees";

/** Charge this price to enrolled students who have no fee for that year, and update those on an older version of it (D-053). */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/fees/programme/[id]/apply">) => {
  const staff = await requireStaff();
  return ok(await applyPriceToStudents((await ctx.params).id, staff.id));
});
