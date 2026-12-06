import { z } from "zod";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import { prisma } from "@/lib/db";
import { aiConfig } from "@/lib/ai/config";
import { toErrorResponse } from "@/lib/errors";
import { todayISO } from "@/lib/config";
import { getStudent, listStudentsPage } from "@/server/students";
import { feesOverview, getStudentAccount, overdueReport } from "@/server/fees";
import { listAssessmentsForStaff } from "@/server/assessments";
import { gradebook, resultsOverview } from "@/server/results";
import { storeProposal, type AgentId } from "./proposals";

// Specialist agents (D-082). Each gets only its own area's tools. Lookups wrap existing read functions;
// propose_* tools only store a proposal (see proposals.ts). Tool results are trimmed JSON.

export type StepLogger = (agent: AgentId, kind: "handoff" | "lookup" | "finding" | "proposal" | "error", text: string) => Promise<void>;
export type ToolCtx = { runId: string; log: StepLogger };

/** JSON for the model: Decimals/Dates become strings, BigInts too, and long results are cut. */
export function toModelJson(v: unknown) {
  const s = JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x));
  return s.length > aiConfig.maxToolResultChars ? `${s.slice(0, aiConfig.maxToolResultChars)}… [cut: ask a narrower question]` : s;
}

/** Wrap a lookup so it logs a plain-language step and never throws into the model loop. */
function lookup<S extends z.ZodType>(ctx: ToolCtx, agent: AgentId, def: { name: string; description: string; inputSchema: S; plain: (i: z.infer<S>) => string; run: (i: z.infer<S>) => Promise<unknown> }) {
  return betaZodTool({
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    run: async (input) => {
      await ctx.log(agent, "lookup", def.plain(input));
      try {
        return toModelJson(await def.run(input));
      } catch (e) {
        return `Error: ${toErrorResponse(e).body.error.message}`;
      }
    },
  });
}

const studentId = z.uuid().describe("The student's id (uuid) from find_students");
const why = z.string().min(5).max(600).describe("One or two plain sentences for staff: why this change is suggested, with the facts you found");

function findStudents(ctx: ToolCtx, agent: AgentId) {
  return lookup(ctx, agent, {
    name: "find_students",
    description: "Search students by name, student number or email, optionally filtered by status and programme code. Returns up to 25 rows with ids.",
    inputSchema: z.object({
      q: z.string().max(100).optional().describe("Name, student number (e.g. SMS-2026-0003) or email; omit to list"),
      status: z.enum(["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"]).optional(),
      programmeCode: z.string().max(20).optional().describe("e.g. MBA"),
      page: z.number().int().min(1).max(40).optional(),
    }),
    plain: (i) => `Searched students${i.q ? ` for “${i.q}”` : ""}${i.programmeCode ? ` on ${i.programmeCode}` : ""}${i.status ? ` (${i.status.toLowerCase()})` : ""}`,
    run: async (i) => {
      const programme = i.programmeCode ? await prisma.programme.findFirst({ where: { code: { equals: i.programmeCode, mode: "insensitive" } } }) : null;
      if (i.programmeCode && !programme) return { error: `No programme with code ${i.programmeCode}.`, programmes: await prisma.programme.findMany({ select: { code: true, name: true } }) };
      const { rows, info } = await listStudentsPage({ q: i.q, status: i.status, programmeId: programme?.id }, i.page ?? 1, 25);
      return {
        total: info.total, page: info.page, pages: info.pageCount,
        students: rows.map((s) => ({ id: s.id, number: s.studentNumber, name: s.fullName, programme: s.programme.code, year: s.yearOfStudy, academicYear: s.academicYear.label, status: s.status, statusReason: s.statusReason })),
      };
    },
  });
}

function studentsAgent(ctx: ToolCtx): BetaRunnableTool<unknown>[] {
  const a: AgentId = "students";
  return [
    findStudents(ctx, a),
    lookup(ctx, a, {
      name: "get_student", description: "Full record for one student (programme, year, status and reason, dates).",
      inputSchema: z.object({ studentId }), plain: () => "Opened a student record", run: (i) => getStudent(i.studentId),
    }),
    betaZodTool({
      name: "propose_status_change",
      description: "Suggest changing a student's enrolment status. Nothing changes until a staff member approves. Allowed: Enrolled→Deferred/Withdrawn/Completed, Deferred→Enrolled/Withdrawn. Deferred and Withdrawn need a reason.",
      inputSchema: z.object({ studentId, status: z.enum(["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"]), reason: z.string().max(500).optional().describe("Reason stored on the student"), why }),
      run: async (i) => propose(ctx, a, "change_status", { studentId: i.studentId, change: { status: i.status, reason: i.reason } }, i.why),
    }),
  ] as BetaRunnableTool<unknown>[];
}

function feesAgent(ctx: ToolCtx): BetaRunnableTool<unknown>[] {
  const a: AgentId = "fees";
  return [
    findStudents(ctx, a),
    lookup(ctx, a, {
      name: "overdue_report", description: `Every student with overdue instalments today (${todayISO()}), worst first, with amount overdue, days overdue and ageing bucket.`,
      inputSchema: z.object({}), plain: () => "Checked overdue fees", run: () => overdueReport(),
    }),
    lookup(ctx, a, {
      name: "student_account", description: "One student's fee schedule (instalments, what is unpaid/overdue), payments and totals (due, paid, balance owed).",
      inputSchema: z.object({ studentId }), plain: () => "Opened a student's fee account",
      run: async (i) => {
        const acc = await getStudentAccount(i.studentId);
        return {
          asOf: acc.asOf, totals: acc.totals,
          schedule: acc.schedule.map((f) => ({ year: f.academicYear.label, net: f.netAmount, installments: f.installments.map((x) => ({ seq: x.sequence, due: x.dueDate, amount: x.amount, unpaid: x.unpaid, overdue: x.isOverdue, daysOverdue: x.daysOverdue, cancelled: !!x.cancelledAt })) })),
          payments: acc.payments.map((p) => ({ type: p.type, amount: p.amount, receivedOn: p.receivedOn, reference: p.reference, method: p.method })),
        };
      },
    }),
    lookup(ctx, a, {
      name: "fees_overview", description: "Prices per programme and year, and how many students are charged, on an outdated price, or have no fee.",
      inputSchema: z.object({}), plain: () => "Checked programme prices", run: () => feesOverview(),
    }),
    betaZodTool({
      name: "propose_payment",
      description: "Suggest recording a payment the student has made (only when staff told you it was received). Never more than the student owes. Nothing is saved until a staff member approves.",
      inputSchema: z.object({
        studentId, amount: z.string().regex(/^\d+(\.\d{1,2})?$/).describe("e.g. 1250.00"), receivedOn: z.string().describe("YYYY-MM-DD, not in the future"),
        reference: z.string().min(3).max(64), method: z.enum(["BANK_TRANSFER", "CARD", "CASH", "CHEQUE", "SPONSOR", "OTHER"]).optional(), note: z.string().max(500).optional(), why,
      }),
      run: async ({ studentId: sid, why: w, ...payment }) => propose(ctx, a, "record_payment", { studentId: sid, payment }, w),
    }),
  ] as BetaRunnableTool<unknown>[];
}

function listAssessments(ctx: ToolCtx, agent: AgentId) {
  return lookup(ctx, agent, {
    name: "list_assessments", description: "Assessments (newest deadline first) with module, programme, deadline, how many students, submitted, late, graded and unpublished counts.",
    inputSchema: z.object({ programmeCode: z.string().max(20).optional() }), plain: (i) => `Listed assessments${i.programmeCode ? ` for ${i.programmeCode}` : ""}`,
    run: async (i) => {
      const rows = await listAssessmentsForStaff(undefined, i.programmeCode ? { module: { programme: { code: { equals: i.programmeCode, mode: "insensitive" } } } } : undefined);
      return rows.slice(0, 60).map((x) => ({ id: x.id, title: x.title, module: x.module.code, programme: x.module.programme.code, deadline: x.deadline, closesAt: x.closesAt, students: x.students, submitted: x.submitted, late: x.late, graded: x.graded, unpublished: x.drafts }));
    },
  });
}

function submissionsLookup(ctx: ToolCtx, agent: AgentId, withGrades: boolean) {
  return lookup(ctx, agent, {
    name: withGrades ? "gradebook" : "assessment_submissions",
    description: withGrades ? "For one assessment: every student, whether they handed in (late?), and their grade, mark and result status (draft/published/withheld)." : "For one assessment: every student, whether they handed in, when, how many versions and whether it was late.",
    inputSchema: z.object({ assessmentId: z.uuid() }), plain: () => (withGrades ? "Opened a gradebook" : "Checked who handed in"),
    run: async (i) => {
      const g = await gradebook(i.assessmentId);
      return {
        assessment: { title: g.assessment.title, module: g.assessment.module.code, deadline: g.assessment.deadline },
        students: g.rows.map((r) => ({
          id: r.student.id, number: r.student.studentNumber, name: r.student.fullName, status: r.student.status,
          handedIn: !!r.submission, submittedAt: r.submission?.latest.submittedAt ?? null, late: r.submission?.late ?? false, versions: r.submission?.versions ?? 0,
          ...(withGrades ? { graded: !!r.grade, outcome: r.grade?.outcome ?? null, mark: r.grade?.mark ?? null, result: r.grade?.resultStatus ?? null } : {}),
        })),
      };
    },
  });
}

function assessmentsAgent(ctx: ToolCtx): BetaRunnableTool<unknown>[] {
  return [findStudents(ctx, "assessments"), listAssessments(ctx, "assessments"), submissionsLookup(ctx, "assessments", false)] as BetaRunnableTool<unknown>[];
}

function resultsAgent(ctx: ToolCtx): BetaRunnableTool<unknown>[] {
  const a: AgentId = "results";
  return [
    findStudents(ctx, a),
    listAssessments(ctx, a),
    submissionsLookup(ctx, a, true),
    lookup(ctx, a, {
      name: "results_overview", description: "Per student with grades: draft, published and withheld counts, withheld reason, and whether they have overdue fees.",
      inputSchema: z.object({}), plain: () => "Checked results", run: () => resultsOverview(),
    }),
    betaZodTool({
      name: "propose_results_release",
      description: "Suggest publishing or withholding ALL of one student's results that are ready. Withholding needs a reason. Publishing to a student with overdue fees is refused unless staff confirm, so suggest withholding (FEES_OUTSTANDING) instead. Never changes a mark.",
      inputSchema: z.object({
        studentId, action: z.enum(["publish", "withhold"]),
        reason: z.enum(["FEES_OUTSTANDING", "ACADEMIC_MISCONDUCT", "MITIGATING_CIRCUMSTANCES", "ADMINISTRATIVE", "OTHER"]).optional(), note: z.string().max(500).optional(), why,
      }),
      run: async ({ studentId: sid, why: w, ...release }) => propose(ctx, a, "release_results", { studentId: sid, release }, w),
    }),
  ] as BetaRunnableTool<unknown>[];
}

async function propose(ctx: ToolCtx, agent: AgentId, action: Parameters<typeof storeProposal>[2], params: unknown, w: string) {
  try {
    const p = await storeProposal(ctx.runId, agent, action, params, w);
    if (!p.duplicate) await ctx.log(agent, "proposal", `Suggested: ${p.summary}`);
    return `Stored for staff approval: ${p.summary}. It has NOT happened yet; tell staff it is waiting for their decision.`;
  } catch (e) {
    return `Could not suggest this: ${toErrorResponse(e).body.error.message}`;
  }
}

export const SPECIALISTS = {
  students: { name: "Students", tools: studentsAgent, area: "who is enrolled, on which programme and year, and enrolment status (enrolled, deferred, withdrawn, completed)" },
  fees: { name: "Fees", tools: feesAgent, area: "what students owe, payments, instalments, overdue fees and programme prices" },
  assessments: { name: "Assessments", tools: assessmentsAgent, area: "assessments, deadlines, who handed in, late or missing work. Looks only, never suggests changes" },
  results: { name: "Results", tools: resultsAgent, area: "grades, what is published or withheld, results ready to publish" },
} as const;
export type SpecialistId = keyof typeof SPECIALISTS;
