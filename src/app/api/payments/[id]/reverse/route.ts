import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { reversalSchema, reversePayment } from "@/server/fees";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/payments/[id]/reverse">) => {
  const staff = await requireStaff();
  const input = reversalSchema.parse(await readJson(req));
  return ok(await reversePayment((await ctx.params).id, input, staff.id), 201);
});
