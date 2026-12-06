import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { createStudent, createStudentSchema, listStudents } from "@/server/students";

export const GET = handle(async (req: Request) => {
  await requireStaff();
  const p = new URL(req.url).searchParams;
  return ok(
    await listStudents({
      q: p.get("q") ?? undefined,
      programmeId: p.get("programmeId") ?? undefined,
      status: p.get("status") ?? undefined,
      academicYearId: p.get("academicYearId") ?? undefined,
    }),
  );
});

export const POST = handle(async (req: Request) => {
  const staff = await requireStaff();
  const input = createStudentSchema.parse(await readJson(req));
  return ok(await createStudent(input, staff.id), 201);
});
