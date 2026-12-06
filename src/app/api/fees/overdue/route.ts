import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { overdueReport } from "@/server/fees";

export const GET = handle(async () => {
  await requireStaff();
  return ok(await overdueReport());
});
