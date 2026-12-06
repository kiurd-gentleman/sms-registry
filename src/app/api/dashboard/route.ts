import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { registryDashboard } from "@/server/dashboard";

export const GET = handle(async () => {
  await requireStaff();
  return ok(await registryDashboard());
});
