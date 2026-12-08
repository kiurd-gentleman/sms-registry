import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";

// The assistant is LOOK-ONLY (D-162, replaces the suggest-then-approve flow of D-082/D-085). Agents have no tool
// that stores a suggested change, and approving one is refused, so the assistant can't change, create or delete
// anything in the registry, even through a suggestion left over from before. Staff make every change themselves on
// the normal pages. Older suggestions stay readable in the Activity log and can still be dismissed (that changes nothing).

export const AGENTS = ["coordinator", "students", "fees", "assessments", "results"] as const;
export type AgentId = (typeof AGENTS)[number];

export const READ_ONLY_MESSAGE =
  "The AI assistant only looks things up. It can't change, create or delete anything; make the change yourself on the registry's own pages.";

async function pendingProposal(id: string) {
  const p = await prisma.aiProposal.findUnique({ where: { id } });
  if (!p) throw notFound("Suggested change");
  if (p.status !== "PENDING") throw new AppError(409, "ALREADY_DECIDED", "Someone has already decided on this change.");
  return p;
}

/** Approving is switched off (D-162): the assistant never changes the registry, not even through a suggestion. */
export async function approveProposal(id: string): Promise<never> {
  await pendingProposal(id);
  throw new AppError(403, "AI_READ_ONLY", READ_ONLY_MESSAGE);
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
