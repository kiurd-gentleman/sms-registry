import { z } from "zod";
import { startBuild } from "@/lib/runner";

const schema = z.object({
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().min(10).max(4000),
  areas: z.array(z.string().max(40)).max(10),
  doneWhen: z.array(z.string().trim().min(3).max(300)).max(12),
  allowMigration: z.boolean(),
  includeUi: z.boolean(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  try {
    const b = await startBuild(parsed.data);
    return Response.json({ id: b.id }, { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 409 });
  }
}
