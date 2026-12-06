import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { createProgramme, listProgrammes, programmeSchema } from "@/server/programmes";

export const GET = handle(async () => {
  await requireStaff();
  return ok(await listProgrammes());
});

export const POST = handle(async (req: Request) => {
  const staff = await requireStaff();
  const input = programmeSchema.parse(await readJson(req));
  return ok(await createProgramme(input, staff.id), 201);
});
