import { after } from "next/server";
import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { executeRun, questionSchema, startRun } from "@/server/ai/orchestrator";
import { listTasks } from "@/server/ai/queries";

// Agents run after the response is sent; the Task page polls GET /api/ai/runs/[id] (D-087).
export const maxDuration = 300;

export const GET = handle(async (req: Request) => {
  const staff = await requireStaff();
  const q = new URL(req.url).searchParams.get("q") ?? undefined;
  return ok(await listTasks(staff.id, { q }));
});

export const POST = handle(async (req: Request) => {
  const staff = await requireStaff();
  const run = await startRun(staff.id, questionSchema.parse(await readJson(req)));
  after(() => executeRun(run.id));
  return ok({ id: run.id }, 201);
});
