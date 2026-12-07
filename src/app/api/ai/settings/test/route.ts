import { z } from "zod";
import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { getConnection } from "@/server/ai/connection";
import { engineFor, testEngine } from "@/server/ai/engine";

const schema = z.object({ mode: z.enum(["api", "claude_code"]).optional() });

/** One tiny round trip through a connection (the active one unless `mode` is given), to check it works. */
export const POST = handle(async (req: Request) => {
  await requireStaff();
  const { mode } = schema.parse(await readJson(req));
  const c = await getConnection();
  const m = mode ?? c.mode;
  if (m === "api" && !c.apiKey) return ok({ ok: false, error: "No API key saved yet." });
  return ok(await testEngine(engineFor(m, c.apiKey, c.ccToken)));
});
