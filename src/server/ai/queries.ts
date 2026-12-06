import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";

// Read side of the Agentic UI pages. A run still RUNNING after 10 minutes was cut off (server restart):
// it is shown as "Couldn't finish" instead of spinning for ever.
const STALE_MS = 10 * 60_000;

export type TaskState = "working" | "need" | "done" | "fail";

function runState(r: { status: string; createdAt: Date; proposals: { status: string }[] }): TaskState {
  if (r.status === "RUNNING") return Date.now() - r.createdAt.getTime() > STALE_MS ? "fail" : "working";
  if (r.proposals.some((p) => p.status === "PENDING")) return "need";
  return r.status === "DONE" ? "done" : "fail";
}

const runListSelect = {
  id: true, question: true, status: true, answer: true, error: true, createdAt: true, finishedAt: true,
  steps: { select: { agent: true }, distinct: ["agent"] },
  proposals: { select: { status: true } },
} satisfies Prisma.AiRunSelect;

function toRow(r: Prisma.AiRunGetPayload<{ select: typeof runListSelect }>) {
  const state = runState(r);
  const pending = r.proposals.filter((p) => p.status === "PENDING").length;
  const approved = r.proposals.filter((p) => p.status === "APPROVED").length;
  const firstLine = (r.answer ?? r.error ?? "").split("\n").find((l) => l.trim() && !l.startsWith("|"))?.replace(/[#*_`>]/g, "").trim() ?? "";
  const result =
    state === "working" ? "Working on it…" :
    state === "fail" ? (r.error ?? "Couldn't finish.") :
    `${firstLine.slice(0, 140)}${pending ? ` · ${pending} change${pending > 1 ? "s" : ""} suggested` : approved ? " · change made" : ""}`;
  return { id: r.id, question: r.question, state, result, createdAt: r.createdAt, agents: r.steps.map((s) => s.agent).filter((a) => a !== "coordinator"), changeMade: approved > 0 };
}

export async function listTasks(staffId: string, opts: { q?: string; take?: number } = {}) {
  const rows = await prisma.aiRun.findMany({
    where: { staffId, ...(opts.q ? { question: { contains: opts.q, mode: "insensitive" } } : {}) },
    select: runListSelect, orderBy: { createdAt: "desc" }, take: opts.take ?? 100,
  });
  return rows.map(toRow);
}

/** Any staff member may open a task (decisions are shared); My tasks lists only your own. */
export async function getTask(id: string) {
  const r = await prisma.aiRun.findFirst({
    where: { id },
    include: {
      followUpOf: { select: { id: true, question: true } },
      staff: { select: { name: true } },
      steps: { orderBy: { seq: "asc" } },
      proposals: { orderBy: { createdAt: "asc" }, include: { student: { select: { id: true, fullName: true, studentNumber: true } }, decidedBy: { select: { name: true } } } },
    },
  });
  if (!r) throw notFound("Task");
  return { ...r, state: runState(r) };
}

const proposalInclude = {
  student: { select: { id: true, fullName: true, studentNumber: true } },
  decidedBy: { select: { name: true } },
  run: { select: { id: true, question: true, staff: { select: { name: true } } } },
} satisfies Prisma.AiProposalInclude;

/** Waiting decisions are shared by all staff (anyone may decide); decided ones newest first. */
export async function listDecisions(which: "waiting" | "decided") {
  return prisma.aiProposal.findMany({
    where: which === "waiting" ? { status: "PENDING" } : { status: { not: "PENDING" } },
    include: proposalInclude,
    orderBy: which === "waiting" ? { createdAt: "asc" } : { decidedAt: "desc" },
    take: 100,
  });
}

export const pendingCount = () => prisma.aiProposal.count({ where: { status: "PENDING" } });

export type ActivityFilters = { q?: string; status?: string; mine?: boolean; days?: number };

export async function activityLog(f: ActivityFilters, staffId: string) {
  const where: Prisma.AiProposalWhereInput = { status: { not: "PENDING" }, decidedAt: { gte: new Date(Date.now() - (f.days ?? 30) * 86_400_000) } };
  if (f.status && ["APPROVED", "REJECTED", "FAILED"].includes(f.status)) where.status = f.status as "APPROVED";
  if (f.mine) where.decidedById = staffId;
  if (f.q) where.student = { OR: [{ fullName: { contains: f.q, mode: "insensitive" } }, { studentNumber: { contains: f.q, mode: "insensitive" } }] };
  return prisma.aiProposal.findMany({ where, include: proposalInclude, orderBy: { decidedAt: "desc" }, take: 200 });
}

export async function homeStats(staffId: string) {
  const since = new Date(Date.now() - 86_400_000);
  const [answered, waiting, approved] = await Promise.all([
    prisma.aiRun.count({ where: { staffId, status: "DONE", createdAt: { gte: since } } }),
    pendingCount(),
    prisma.aiProposal.count({ where: { status: "APPROVED", decidedAt: { gte: since } } }),
  ]);
  return { answered, waiting, approved };
}

/** Tasks each agent helped with in the last 24 hours (Agents page). */
export async function agentActivityToday() {
  const rows = await prisma.aiStep.groupBy({ by: ["agent", "runId"], where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  const out: Record<string, number> = {};
  for (const r of rows) out[r.agent] = (out[r.agent] ?? 0) + 1;
  return out;
}
