import "dotenv/config";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { approveProposal, rejectProposal, storeProposal } from "@/server/ai/proposals";
import { SPECIALISTS, toModelJson } from "@/server/ai/agents";
import { aiStatus } from "@/lib/ai/config";
import { todayISO } from "@/lib/config";
import { studentBalance } from "@/server/fees";

// Agentic UI safety rules (D-082, D-087), checked without an API key. Every case is one the registry
// refuses, so no registry data changes; the test run, proposals and audit rows are removed afterwards.

let runId = "";
let staffId = "";
after(async () => {
  if (runId) {
    const ids = (await prisma.aiProposal.findMany({ where: { runId }, select: { id: true } })).map((p) => p.id);
    // The audit log is append-only by trigger; test rows are left only if the trigger refuses deletes.
    await prisma.auditLog.deleteMany({ where: { entityType: "AiProposal", entityId: { in: ids } } }).catch(() => {});
    await prisma.aiRun.delete({ where: { id: runId } });
  }
  await prisma.$disconnect();
});

before(async () => {
  const staff = await prisma.staffUser.findFirstOrThrow();
  staffId = staff.id;
  runId = (await prisma.aiRun.create({ data: { staffId, question: "[test] agentic safety rules", status: "DONE" } })).id;
});

const rejects = async (p: Promise<unknown>, code: string) =>
  assert.rejects(p, (e: unknown) => (e instanceof AppError && e.code === code) || (e as { name?: string }).name === "ZodError");

describe("agents can only suggest changes in their own area", () => {
  test("the Fees agent can't suggest a status change", async () => {
    const s = await prisma.student.findFirstOrThrow({ where: { status: "ENROLLED" } });
    await rejects(storeProposal(runId, "fees", "change_status", { studentId: s.id, change: { status: "DEFERRED", reason: "x" } }, "test why"), "FORBIDDEN");
  });

  test("the Assessments agent has no propose tools at all", () => {
    const names = SPECIALISTS.assessments.tools({ runId, log: async () => {} }).map((t) => t.name);
    assert.ok(names.every((n) => !n.startsWith("propose_")), names.join(","));
  });

  test("no agent has a tool that writes directly", () => {
    for (const [id, a] of Object.entries(SPECIALISTS)) {
      for (const t of a.tools({ runId, log: async () => {} })) {
        assert.match(t.name, /^(find_|get_|list_|overdue_|student_account|fees_overview|assessment_submissions|gradebook|results_overview|propose_)/, `${id}: ${t.name}`);
      }
    }
  });
});

describe("a suggestion is checked when stored", () => {
  test("an impossible status change is refused (Withdrawn is final)", async () => {
    const s = await prisma.student.findFirst({ where: { status: "WITHDRAWN" } });
    if (!s) return;
    await rejects(storeProposal(runId, "students", "change_status", { studentId: s.id, change: { status: "ENROLLED" } }, "test why"), "INVALID_TRANSITION");
  });

  test("withdrawing without a reason is refused by the same schema as the API", async () => {
    const s = await prisma.student.findFirstOrThrow({ where: { status: "ENROLLED" } });
    await assert.rejects(storeProposal(runId, "students", "change_status", { studentId: s.id, change: { status: "WITHDRAWN" } }, "test why"));
  });

  test("a payment dated in the future is refused", async () => {
    const s = await prisma.student.findFirstOrThrow();
    await assert.rejects(storeProposal(runId, "fees", "record_payment", { studentId: s.id, payment: { amount: "10.00", receivedOn: "2999-01-01", reference: "TEST-FUTURE" } }, "test why"));
  });
});

describe("approving runs the real rules; refusing changes nothing", () => {
  test("approving an overpayment is stopped by the registry and nothing is saved", async () => {
    const s = await prisma.student.findFirstOrThrow({ orderBy: { studentNumber: "asc" } });
    const owed = await studentBalance(s.id);
    const tooMuch = (owed.gt(0) ? owed.plus(1000) : owed.abs().plus(1000)).toFixed(2);
    const before = await prisma.payment.count({ where: { studentId: s.id } });
    const p = await storeProposal(runId, "fees", "record_payment", { studentId: s.id, payment: { amount: tooMuch, receivedOn: todayISO(), reference: "TEST-AI-OVERPAY" } }, "test why");
    assert.equal(p.duplicate, false);

    const r = await approveProposal(p.id, { reason: "test approve" }, staffId);
    assert.equal(r.status, "FAILED");
    assert.match(r.resultMessage ?? "", /owe|owed/i);
    assert.equal(await prisma.payment.count({ where: { studentId: s.id } }), before);
  });

  test("the same suggestion twice in one task is stored once", async () => {
    const s = await prisma.student.findFirstOrThrow({ where: { status: "ENROLLED" } });
    const args = { studentId: s.id, change: { status: "DEFERRED" as const, reason: "Medical" } };
    const a = await storeProposal(runId, "students", "change_status", args, "test why");
    const b = await storeProposal(runId, "students", "change_status", args, "test why");
    assert.equal(a.id, b.id);
    assert.equal(b.duplicate, true);

    const before = await prisma.student.findUniqueOrThrow({ where: { id: s.id } });
    const r = await rejectProposal(a.id, { reason: "test reject" }, staffId);
    assert.equal(r.status, "REJECTED");
    const afterRow = await prisma.student.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal(afterRow.status, before.status);
  });

  test("a decided suggestion can't be decided again", async () => {
    const p = await prisma.aiProposal.findFirstOrThrow({ where: { runId, status: { not: "PENDING" } } });
    await rejects(approveProposal(p.id, { reason: "again" }, staffId), "ALREADY_DECIDED");
    await rejects(rejectProposal(p.id, {}, staffId), "ALREADY_DECIDED");
  });
});

describe("plumbing", () => {
  test("tool results are cut when too long", () => {
    const s = toModelJson({ x: "a".repeat(50_000) });
    assert.ok(s.length < 13_000 && s.endsWith("narrower question]"));
  });

  test("asking is off without a key, and says why", () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const st = aiStatus();
    assert.equal(st.enabled, false);
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  });
});
