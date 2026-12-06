import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { connectionView, updateConnection, updateSchema } from "@/server/ai/connection";

// AI assistant connection (D-093): which one is active (API key / Claude Code), and the saved API key.
// Any signed-in staff member may change it; every change is in the audit log. The key never comes back.

export const GET = handle(async () => {
  await requireStaff();
  return ok(await connectionView());
});

export const PATCH = handle(async (req: Request) => {
  const staff = await requireStaff();
  return ok(await updateConnection(updateSchema.parse(await readJson(req)), staff.id));
});
