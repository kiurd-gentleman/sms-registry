import { AppError, handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { submitWork } from "@/server/assessments";

/** Student uploads a PDF/DOCX as multipart/form-data in a field named "file". */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/assessments/[id]/submissions">) => {
  const student = await requireStudent();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new AppError(400, "BAD_FORM", "Send the file as multipart/form-data in a field named \"file\".");
  }
  const file = form.get("file");
  const result = await submitWork(student.id, (await ctx.params).id, file instanceof File ? file : null);
  return ok(result, 201);
});
