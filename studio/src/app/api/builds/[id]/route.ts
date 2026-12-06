import { z } from "zod";
import { addMessage, approvePlan, discard, merge, replan, recheck, requestChanges, resume, stop } from "@/lib/runner";
import { getBuild } from "@/lib/store";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), note: z.string().max(1000).optional() }),
  z.object({ action: z.literal("replan"), text: z.string().trim().min(3).max(2000) }),
  z.object({ action: z.literal("message"), text: z.string().trim().min(2).max(2000) }),
  z.object({ action: z.literal("changes"), text: z.string().trim().min(3).max(4000) }),
  z.object({ action: z.literal("stop") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("recheck") }),
  z.object({ action: z.literal("merge"), confirmed: z.boolean() }),
  z.object({ action: z.literal("discard") }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!getBuild(id)) return Response.json({ error: "Build not found" }, { status: 404 });
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const a = p.data;
    if (a.action === "approve") approvePlan(id, a.note);
    else if (a.action === "replan") replan(id, a.text);
    else if (a.action === "message") addMessage(id, a.text);
    else if (a.action === "changes") requestChanges(id, a.text);
    else if (a.action === "stop") stop(id);
    else if (a.action === "resume") resume(id);
    else if (a.action === "recheck") recheck(id);
    else if (a.action === "merge") await merge(id, a.confirmed);
    else if (a.action === "discard") await discard(id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 409 });
  }
}
