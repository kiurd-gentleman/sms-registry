import { AGENT_META } from "./meta";
import type { DecisionView } from "./decision-card";

type P = {
  id: string; agent: string; action: string; summary: string; why: string; before: string | null; after: string | null; createdAt: Date; params: unknown;
  student: { id: string; fullName: string; studentNumber: string } | null;
  run?: { id: string; question: string; staff: { name: string } };
};

export function ago(d: Date) {
  const m = Math.round((Date.now() - d.getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const days = Math.round(h / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

function undoText(p: P) {
  if (p.action === "record_payment") return "Yes. Reverse the payment on the student's Fees card, with a reason.";
  if (p.action === "release_results") return "Yes. Publish or withhold again from the Results page.";
  const status = (p.params as { change?: { status?: string } })?.change?.status;
  return status === "WITHDRAWN" || status === "COMPLETED" ? "No. Withdrawn and Completed are final in the registry." : "Yes. Change the status back on the student's page.";
}

export function toDecisionView(p: P, withQuestion = true): DecisionView {
  return {
    id: p.id, agent: p.agent, agentName: AGENT_META[p.agent]?.name ?? p.agent, summary: p.summary, why: p.why, before: p.before, after: p.after,
    student: p.student, age: ago(p.createdAt), undo: undoText(p),
    ...(withQuestion && p.run ? { question: p.run.question, runId: p.run.id, askedBy: p.run.staff.name } : {}),
  };
}
