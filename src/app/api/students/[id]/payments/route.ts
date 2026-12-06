import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { paymentSchema, recordPayment } from "@/server/fees";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/students/[id]/payments">) => {
  const staff = await requireStaff();
  const input = paymentSchema.parse(await readJson(req));
  return ok(await recordPayment((await ctx.params).id, input, staff.id), 201);
});
