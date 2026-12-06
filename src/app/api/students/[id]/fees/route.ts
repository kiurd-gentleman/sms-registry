import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { assignFee, assignFeeSchema } from "@/server/fees";

/** Assign the programme fee for a year, or re-price it with a discount/scholarship. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/students/[id]/fees">) => {
  const staff = await requireStaff();
  const input = assignFeeSchema.parse(await readJson(req));
  return ok(await assignFee((await ctx.params).id, input, staff.id), 201);
});
