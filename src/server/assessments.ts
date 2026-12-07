import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { PAGE_SIZE, pageInfo } from "@/lib/pagination";
import { audit } from "@/lib/audit";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { appConfig } from "@/lib/config";
import { storage } from "@/lib/storage";

// ───────── Window rules (single source, used by API and UI) ─────────

export type WindowState =
  | { kind: "open" } //               now ≤ deadline: submit / resubmit freely
  | { kind: "late-allowed" } //       deadline < now ≤ closesAt, nothing submitted yet: one late submission
  | { kind: "late-blocked" } //       deadline < now, already submitted on time: keep the on-time work
  | { kind: "closed" }; //            now > closesAt

export function submissionWindow(a: { deadline: Date; closesAt: Date | null }, hasSubmission: boolean, now = new Date()): WindowState {
  if (now <= a.deadline) return { kind: "open" };
  if (a.closesAt && now > a.closesAt) return { kind: "closed" };
  return hasSubmission ? { kind: "late-blocked" } : { kind: "late-allowed" };
}

export const isLate = (submittedAt: Date, deadline: Date) => submittedAt > deadline;

// ───────── Staff: assessments ─────────

export const assessmentSchema = z
  .object({
    moduleId: z.uuid("Choose a module."),
    title: z.string().trim().min(3, "Enter a title.").max(200),
    description: z.string().trim().max(5000).optional(),
    deadline: z.iso.datetime({ offset: true, message: "Enter a valid deadline." }),
    closesAt: z.iso.datetime({ offset: true }).optional().or(z.literal("")),
  })
  .refine((v) => !v.closesAt || new Date(v.closesAt) >= new Date(v.deadline), {
    message: "The final cut-off must be on or after the deadline.",
    path: ["closesAt"],
  });

export async function createAssessment(input: z.infer<typeof assessmentSchema>, actorId: string) {
  const mod = await prisma.module.findUnique({ where: { id: input.moduleId } });
  if (!mod) throw new AppError(400, "VALIDATION", "Choose a module.", { moduleId: "Unknown module." });
  return prisma.$transaction(async (tx) => {
    const a = await tx.assessment.create({
      data: {
        moduleId: input.moduleId,
        title: input.title,
        description: input.description || null,
        deadline: new Date(input.deadline),
        closesAt: input.closesAt ? new Date(input.closesAt) : null,
        createdById: actorId,
      },
    });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Assessment", entityId: a.id, action: "assessment.created", after: { title: a.title, deadline: a.deadline } });
    return a;
  });
}

/**
 * Staff list. `students` = who is expected to take it, same rule as the gradebook (D-054):
 * everyone ENROLLED on the module's programme, plus anyone (any status) who already has work or a grade on it.
 */
export async function listAssessmentsForStaff(window?: { skip: number; take: number }, where?: Prisma.AssessmentWhereInput) {
  const [rows, enrolled] = await Promise.all([
    prisma.assessment.findMany({
      ...window,
      where,
      include: {
        module: { include: { programme: { select: { code: true } } } },
        submissions: { select: { id: true, lastSubmittedAt: true, studentId: true, student: { select: { status: true } } } },
        grades: { select: { resultStatus: true, studentId: true, student: { select: { status: true } } } },
      },
      orderBy: { deadline: "desc" },
    }),
    prisma.student.groupBy({ by: ["programmeId"], where: { status: "ENROLLED" }, _count: { _all: true } }),
  ]);
  const enrolledBy = new Map(enrolled.map((e) => [e.programmeId, e._count._all]));
  return rows.map((a) => ({
    ...a,
    students:
      (enrolledBy.get(a.module.programmeId) ?? 0) +
      new Set([...a.submissions, ...a.grades].filter((x) => x.student.status !== "ENROLLED").map((x) => x.studentId)).size,
    submitted: a.submissions.length,
    late: a.submissions.filter((s) => s.lastSubmittedAt > a.deadline).length,
    graded: a.grades.length,
    drafts: a.grades.filter((g) => g.resultStatus === "DRAFT").length,
  }));
}

/** One page of the staff Assessments list (D-068), newest deadline first. */
export type AssessmentFilters = { q?: string; programmeId?: string };

/** Search (D-071): title, brief, module code/title, programme code/name; optional programme filter. */
function assessmentWhere(f: AssessmentFilters): Prisma.AssessmentWhereInput {
  const q = f.q?.trim();
  const where: Prisma.AssessmentWhereInput = {};
  if (q) {
    const has = { contains: q, mode: "insensitive" as const };
    where.OR = [
      { title: has },
      { description: has },
      { module: { code: has } },
      { module: { title: has } },
      { module: { programme: { code: has } } },
      { module: { programme: { name: has } } },
    ];
  }
  if (f.programmeId) where.module = { programmeId: f.programmeId };
  return where;
}

export async function listAssessmentsPage(page: number, f: AssessmentFilters = {}, size = PAGE_SIZE) {
  const where = assessmentWhere(f);
  const { skip, ...info } = pageInfo(await prisma.assessment.count({ where }), page, size);
  return { rows: await listAssessmentsForStaff({ skip, take: size }, where), info };
}

export async function modulesForSelect() {
  return prisma.module.findMany({ include: { programme: { select: { code: true } } }, orderBy: { code: "asc" } });
}

// ───────── Student: assessments & submissions ─────────

export async function listAssessmentsForStudent(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId }, include: { programme: true } });
  if (!student) throw notFound("Student");
  const rows = await prisma.assessment.findMany({
    where: { module: { programmeId: student.programmeId } },
    include: {
      module: true,
      submissions: { where: { studentId }, include: { versions: { orderBy: { versionNumber: "desc" } } } },
    },
    orderBy: { deadline: "asc" },
  });
  return { student, assessments: rows.map((a) => ({ ...a, submission: a.submissions[0] ?? null })) };
}

export async function getAssessmentForStudent(studentId: string, assessmentId: string) {
  const { student, assessments } = await listAssessmentsForStudent(studentId);
  const a = assessments.find((x) => x.id === assessmentId);
  if (!a) throw notFound("Assessment");
  return { student, assessment: a, window: submissionWindow(a, Boolean(a.submission)) };
}

const MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

/** Trust the file's first bytes, not its name or the browser's MIME type. */
function detectType(buf: Buffer, filename: string): keyof typeof MIME | null {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf" && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  // DOCX is a ZIP package ("PK\x03\x04") containing a word/ part.
  if (ext === "docx" && buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && buf.includes(Buffer.from("word/"))) return "docx";
  return null;
}

export async function submitWork(studentId: string, assessmentId: string, file: File | null) {
  if (!file || file.size === 0) throw new AppError(400, "VALIDATION", "Choose a PDF or DOCX file to upload.", { file: "Required." });
  if (file.size > appConfig.maxUploadBytes) throw new AppError(400, "FILE_TOO_LARGE", "The file is larger than 10 MB.", { file: "Max 10 MB." });

  const student = await prisma.student.findUnique({ where: { id: studentId }, include: { programme: true } });
  if (!student) throw notFound("Student");
  if (student.status !== "ENROLLED") {
    throw new AppError(403, "NOT_ENROLLED", `Only enrolled students can submit work. Your status is ${student.status.toLowerCase()}.`);
  }
  const assessment = await prisma.assessment.findUnique({ where: { id: assessmentId }, include: { module: true } });
  if (!assessment) throw notFound("Assessment");
  if (assessment.module.programmeId !== student.programmeId) throw forbidden("This assessment isn't part of your programme.");

  const existing = await prisma.submission.findUnique({
    where: { studentId_assessmentId: { studentId, assessmentId } },
    include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
  });
  const now = new Date();
  const w = submissionWindow(assessment, Boolean(existing), now);
  if (w.kind === "closed") throw new AppError(409, "CLOSED", "This assessment is closed. Contact your module leader.");
  if (w.kind === "late-blocked") {
    throw new AppError(409, "LATE_RESUBMISSION", "The deadline has passed. Your on-time submission stands and can't be replaced with a late one.");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const type = detectType(buf, file.name);
  if (!type) throw new AppError(400, "FILE_TYPE", "Only PDF or DOCX files are accepted.", { file: "PDF or DOCX only." });
  const sha256 = createHash("sha256").update(buf).digest("hex");
  if (existing?.versions[0]?.sha256 === sha256) {
    throw new AppError(409, "DUPLICATE", "This file is identical to your latest upload, so nothing changed.");
  }

  const storageKey = `${randomUUID()}.${type}`;
  await storage.put(storageKey, buf);
  try {
    return await prisma.$transaction(async (tx) => {
      const sub = existing
        ? await tx.submission.update({ where: { id: existing.id }, data: { lastSubmittedAt: now } })
        : await tx.submission.create({ data: { studentId, assessmentId, lastSubmittedAt: now } });
      const versionNumber = (existing?.versions[0]?.versionNumber ?? 0) + 1;
      const version = await tx.submissionVersion.create({
        data: { submissionId: sub.id, versionNumber, storageKey, originalFilename: file.name.slice(0, 255), mimeType: MIME[type], sizeBytes: buf.length, sha256, submittedAt: now },
      });
      return { submission: sub, version, late: isLate(now, assessment.deadline) };
    });
  } catch (e) {
    await storage.remove(storageKey); // keep disk and database consistent
    throw e;
  }
}

/** Download check: staff can read any file; a student only their own. */
export async function getSubmissionFile(versionId: string, viewer: { role: "staff" } | { role: "student"; studentId: string }) {
  const v = await prisma.submissionVersion.findUnique({ where: { id: versionId }, include: { submission: true } });
  if (!v) throw notFound("File");
  if (viewer.role === "student" && v.submission.studentId !== viewer.studentId) throw forbidden();
  return { version: v, data: await storage.get(v.storageKey) };
}
