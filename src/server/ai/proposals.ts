import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, notFound, toErrorResponse } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import { changeStatus, changeStatusSchema, ALLOWED_TRANSITIONS } from "@/server/students";
import { paymentSchema, recordPayment } from "@/server/fees";
import { releaseResults, releaseSchema } from "@/server/results";

// Agents never write (D-082). A "write" tool only stores one of these proposals. Approving one runs the
// same server function the normal screens use, with the approving staff member as the actor, so every
// registry rule (status transitions, overpayment cap, overdue-fees guard, audit) applies unchanged.

export const AGENTS = ["coordinator", "students", "fees", "assessments", "results"] as const;
export type AgentId = (typeof AGENTS)[number];

const uuid = z.uuid();

/** Each action: which agent may suggest it, its params schema (the API route's schema + student id), and how it runs. */
export const ACTIONS = {
  change_status: {
    agent: "students" as AgentId,
    params: z.object({ studentId: uuid, change: changeStatusSchema }),
    run: (p: { studentId: string; change: z.infer<typeof changeStatusSchema> }, actorId: string) => changeStatus(p.studentId, p.change, actorId),
  },
  record_payment: {
    agent: "fees" as AgentId,
    params: z.object({ studentId: uuid, payment: paymentSchema }),
    run: (p: { studentId: string; payment: z.infer<typeof paymentSchema> }, actorId: string) => recordPayment(p.studentId, p.payment, actorId),
  },
  release_results: {
    agent: "results" as AgentId,
    params: z.object({ studentId: uuid, release: releaseSchema }),
    run: (p: { studentId: string; release: z.infer<typeof releaseSchema> }, actorId: string) => releaseResults(p.studentId, p.release, actorId),
  },
} as const;
export type ActionId = keyof typeof ACTIONS;

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** Plain-language summary + Now → After for the review step, built from the database, not from the model. */
async function describe(action: ActionId, params: unknown) {
  if (action === "change_status") {
    const p = ACTIONS.change_status.params.parse(params);
    const s = await prisma.student.findUnique({ where: { id: p.studentId }, select: { fullName: true, status: true } });
    if (!s) throw notFound("Student");
    if (!ALLOWED_TRANSITIONS[s.status].includes(p.change.status)) {
      throw new AppError(400, "INVALID_TRANSITION", `${s.fullName} is ${label(s.status)}; that can't change to ${label(p.change.status)}.`);
    }
    return { studentId: p.studentId, summary: `Change ${s.fullName}'s status to ${label(p.change.status)}`, before: label(s.status), after: label(p.change.status) };
  }
  if (action === "record_payment") {
    const p = ACTIONS.record_payment.params.parse(params);
    const s = await prisma.student.findUnique({ where: { id: p.studentId }, select: { fullName: true } });
    if (!s) throw notFound("Student");
    return {
      studentId: p.studentId,
      summary: `Record a payment of ${formatMoney(p.payment.amount)} from ${s.fullName} (ref ${p.payment.reference})`,
      before: "Not recorded",
      after: `${formatMoney(p.payment.amount)} received ${p.payment.receivedOn}`,
    };
  }
  const p = ACTIONS.release_results.params.parse(params);
  const s = await prisma.student.findUnique({ where: { id: p.studentId }, select: { fullName: true } });
  if (!s) throw notFound("Student");
  const publish = p.release.action === "publish";
  return {
    studentId: p.studentId,
    summary: publish ? `Publish ${s.fullName}'s results` : `Withhold ${s.fullName}'s results (${label(p.release.reason ?? "OTHER").replace(/_/g, " ")})`,
    before: publish ? "Not visible to the student" : "Visible or ready",
    after: publish ? "Published" : "Withheld",
  };
}

/** Called by an agent's propose_* tool. Validates now; validated again at approval. Returns a short line for the model. */
export async function storeProposal(runId: string, agent: AgentId, action: ActionId, params: unknown, why: string) {
  if (ACTIONS[action].agent !== agent) throw new AppError(403, "FORBIDDEN", `The ${agent} agent can't suggest ${action}.`);
  const parsed = ACTIONS[action].params.parse(params);
  const d = await describe(action, parsed);
  const pending = await prisma.aiProposal.findFirst({ where: { runId, action, studentId: d.studentId, status: "PENDING" } });
  if (pending) return { id: pending.id, summary: pending.summary, duplicate: true };
  const p = await prisma.aiProposal.create({
    data: { runId, agent, action, params: parsed as object, studentId: d.studentId, summary: d.summary, why: why.slice(0, 1000), before: d.before, after: d.after },
  });
  return { id: p.id, summary: p.summary, duplicate: false };
}

export const decisionSchema = z.object({
  reason: z.string().trim().min(3, "Say why in a few words, e.g. 'confirmed with the student'.").max(500),
});

async function pendingProposal(id: string) {
  const p = await prisma.aiProposal.findUnique({ where: { id } });
  if (!p) throw notFound("Suggested change");
  if (p.status !== "PENDING") throw new AppError(409, "ALREADY_DECIDED", "Someone has already decided on this change.");
  return p;
}

/**
 * Staff approve: re-validate, run the real server function as the staff member, record the outcome.
 * If the registry refuses (rules changed since the suggestion), the proposal becomes FAILED with the reason;
 * it is not an error for the person approving.
 */
export async function approveProposal(id: string, input: z.infer<typeof decisionSchema>, actorId: string) {
  const p = await pendingProposal(id);
  // Claim it first so two people pressing Approve at once can't run the change twice.
  const claimed = await prisma.aiProposal.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED", decidedById: actorId, decidedAt: new Date(), decisionReason: input.reason } });
  if (claimed.count === 0) throw new AppError(409, "ALREADY_DECIDED", "Someone has already decided on this change.");

  const action = p.action as ActionId;
  let resultMessage: string;
  let status: "APPROVED" | "FAILED" = "APPROVED";
  try {
    const def = ACTIONS[action];
    if (!def) throw new AppError(400, "UNKNOWN_ACTION", "This kind of change is no longer supported.");
    const params = def.params.parse(p.params);
    await (def.run as (p: unknown, a: string) => Promise<unknown>)(params, actorId);
    resultMessage = "Saved.";
  } catch (e) {
    status = "FAILED";
    resultMessage = toErrorResponse(e).body.error.message;
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.aiProposal.update({ where: { id }, data: { status, resultMessage } });
    await audit(tx, {
      actorType: "STAFF", actorId, entityType: "AiProposal", entityId: id,
      action: status === "APPROVED" ? "ai.proposal.approved" : "ai.proposal.refused_by_rules",
      reason: input.reason, after: { action, summary: p.summary, result: resultMessage },
    });
    return updated;
  });
}

export async function rejectProposal(id: string, input: { reason?: string }, actorId: string) {
  await pendingProposal(id);
  const reason = input.reason?.trim().slice(0, 500) || null;
  return prisma.$transaction(async (tx) => {
    const r = await tx.aiProposal.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", decidedById: actorId, decidedAt: new Date(), decisionReason: reason } });
    if (r.count === 0) throw new AppError(409, "ALREADY_DECIDED", "Someone has already decided on this change.");
    await audit(tx, { actorType: "STAFF", actorId, entityType: "AiProposal", entityId: id, action: "ai.proposal.rejected", reason });
    return tx.aiProposal.findUniqueOrThrow({ where: { id } });
  });
}
