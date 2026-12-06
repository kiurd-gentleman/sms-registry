import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { feesOverview, programmeFeeSchema, upsertProgrammeFee } from "@/server/fees";

export const GET = handle(async () => {
  await requireStaff();
  return ok(await feesOverview());
});

export const PUT = handle(async (req: Request) => {
  const staff = await requireStaff();
  const input = programmeFeeSchema.parse(await readJson(req));
  return ok(await upsertProgrammeFee(input, staff.id));
});
