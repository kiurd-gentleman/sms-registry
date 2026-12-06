import { handle } from "@/lib/errors";
import { requireSession } from "@/lib/session";
import { getSubmissionFile } from "@/server/assessments";

/** Download a submitted file. Staff: any file. Student: only their own. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/files/[versionId]">) => {
  const s = await requireSession();
  const viewer = s.role === "staff" ? ({ role: "staff" } as const) : ({ role: "student", studentId: s.student.id } as const);
  const { version, data } = await getSubmissionFile((await ctx.params).versionId, viewer);
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": version.mimeType,
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(version.originalFilename)}`,
      "x-content-type-options": "nosniff",
    },
  });
});
