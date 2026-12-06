import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";

// Programmes module (D-062): the programmes the Registry offers, their modules, and (on the same page) their prices per year.

export const programmeSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "2–20 letters, numbers or dashes, e.g. MSC-DS."),
  name: z.string().trim().min(3, "Enter the programme's full name.").max(200),
  durationYears: z.coerce.number().int().min(1, "1 to 6 years.").max(6, "1 to 6 years."),
});

/** Programmes, optionally searched (D-071) by code, name, or one of their modules' code/title. */
export async function listProgrammes(q?: string) {
  const term = q?.trim();
  const has = term ? { contains: term, mode: "insensitive" as const } : undefined;
  const rows = await prisma.programme.findMany({
    where: has ? { OR: [{ code: has }, { name: has }, { modules: { some: { OR: [{ code: has }, { title: has }] } } }] } : undefined,
    include: {
      modules: { select: { id: true, code: true, title: true, _count: { select: { assessments: true } } }, orderBy: { code: "asc" } },
      _count: { select: { students: { where: { status: "ENROLLED" } } } },
      // any status: decides whether Delete is allowed (D-063)
      students: { select: { id: true }, take: 1 },
    },
    orderBy: { code: "asc" },
  });
  return rows.map((p) => ({ id: p.id, code: p.code, name: p.name, durationYears: p.durationYears, modules: p.modules.map((m) => ({ id: m.id, code: m.code, title: m.title, assessments: m._count.assessments })), enrolled: p._count.students, hasAnyStudents: p.students.length > 0 }));
}

export async function createProgramme(input: z.infer<typeof programmeSchema>, actorId: string) {
  if (await prisma.programme.findUnique({ where: { code: input.code } })) {
    throw new AppError(409, "DUPLICATE", "A programme with this code already exists.", { code: "This code is already used." });
  }
  return prisma.$transaction(async (tx) => {
    const p = await tx.programme.create({ data: input });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Programme", entityId: p.id, action: "programme.created", after: input });
    return p;
  });
}

/** Edit name, code or length (D-063). Code stays unique. Students, modules and prices keep pointing at the same programme. */
export async function updateProgramme(id: string, input: z.infer<typeof programmeSchema>, actorId: string) {
  const before = await prisma.programme.findUnique({ where: { id } });
  if (!before) throw notFound("Programme");
  const clash = await prisma.programme.findFirst({ where: { code: input.code, NOT: { id } } });
  if (clash) throw new AppError(409, "DUPLICATE", "A programme with this code already exists.", { code: "This code is already used." });
  return prisma.$transaction(async (tx) => {
    const p = await tx.programme.update({ where: { id }, data: input });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "Programme", entityId: id, action: "programme.updated",
      before: { code: before.code, name: before.name, durationYears: before.durationYears }, after: input,
    });
    return p;
  });
}

/**
 * Delete only an unused programme (D-063): no students of any status (their records and fee history point at it)
 * and no modules (assessments hang off them). Its prices are removed with it. Otherwise 409 IN_USE saying what blocks it.
 */
export async function deleteProgramme(id: string, actorId: string) {
  const p = await prisma.programme.findUnique({ where: { id }, include: { _count: { select: { students: true, modules: true, fees: true } } } });
  if (!p) throw notFound("Programme");
  const { students, modules } = p._count;
  if (students || modules) {
    const parts = [students && `${students} ${students === 1 ? "student" : "students"}`, modules && `${modules} ${modules === 1 ? "module" : "modules"}`].filter(Boolean);
    throw new AppError(409, "IN_USE", `Can't delete ${p.code}: ${parts.join(" and ")} still belong to it. Only an unused programme can be deleted (delete its modules first).`, undefined, { students, modules });
  }
  await prisma.$transaction(async (tx) => {
    await tx.programmeFee.deleteMany({ where: { programmeId: id } });
    await tx.programme.delete({ where: { id } });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Programme", entityId: id, action: "programme.deleted", before: { code: p.code, name: p.name, durationYears: p.durationYears, prices: p._count.fees } });
  });
  return { deleted: true };
}

// ───────── Modules of a programme (D-065) ─────────

export const moduleSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "2–20 letters, numbers or dashes, e.g. CS103."),
  title: z.string().trim().min(3, "Enter the module's title.").max(200),
});

async function assertModuleCodeFree(code: string, exceptId?: string) {
  const clash = await prisma.module.findFirst({ where: { code, ...(exceptId ? { NOT: { id: exceptId } } : {}) } });
  if (clash) throw new AppError(409, "DUPLICATE", "A module with this code already exists.", { code: "This code is already used." });
}

/** Add a module to a programme. Its assessments are then for every student enrolled on that programme. */
export async function createModule(programmeId: string, input: z.infer<typeof moduleSchema>, actorId: string) {
  if (!(await prisma.programme.findUnique({ where: { id: programmeId } }))) throw notFound("Programme");
  await assertModuleCodeFree(input.code);
  return prisma.$transaction(async (tx) => {
    const m = await tx.module.create({ data: { ...input, programmeId } });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Module", entityId: m.id, action: "module.created", after: { ...input, programmeId } });
    return m;
  });
}

/** Edit code/title. A module can't move to another programme: its assessments' students would silently change. */
export async function updateModule(id: string, input: z.infer<typeof moduleSchema>, actorId: string) {
  const before = await prisma.module.findUnique({ where: { id } });
  if (!before) throw notFound("Module");
  await assertModuleCodeFree(input.code, id);
  return prisma.$transaction(async (tx) => {
    const m = await tx.module.update({ where: { id }, data: input });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Module", entityId: id, action: "module.updated", before: { code: before.code, title: before.title }, after: input });
    return m;
  });
}

/** Delete only a module with no assessments (submissions and marks hang off them); else 409 IN_USE. */
export async function deleteModule(id: string, actorId: string) {
  const m = await prisma.module.findUnique({ where: { id }, include: { _count: { select: { assessments: true } } } });
  if (!m) throw notFound("Module");
  const n = m._count.assessments;
  if (n) throw new AppError(409, "IN_USE", `Can't delete ${m.code}: it has ${n} ${n === 1 ? "assessment" : "assessments"}. Only a module with no assessments can be deleted.`);
  await prisma.$transaction(async (tx) => {
    await tx.module.delete({ where: { id } });
    await audit(tx, { actorType: "STAFF", actorId, entityType: "Module", entityId: id, action: "module.deleted", before: { code: m.code, title: m.title, programmeId: m.programmeId } });
  });
  return { deleted: true };
}
