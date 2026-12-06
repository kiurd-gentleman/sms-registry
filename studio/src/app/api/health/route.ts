import { runHealth } from "@/lib/health";

export const maxDuration = 900;

export async function POST() {
  return Response.json(await runHealth());
}
