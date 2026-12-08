import "dotenv/config";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { approveProposal, rejectProposal } from "@/server/ai/proposals";
import { SPECIALISTS, toModelJson } from "@/server/ai/agents";
import { aiStatus, CLAUDE_TOKEN_NOT_API_KEY, connectionView, getConnection, NOT_A_CLAUDE_TOKEN, updateConnection, updateSchema } from "@/server/ai/connection";
import { promptFor, questionSchema } from "@/server/ai/orchestrator";
import { readEnvValue, writeEnvValue } from "@/lib/env-file";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Agentic UI safety rules (D-082, D-087, D-162), checked without an API key. Every case is one the registry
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

// The read tools every agent may have. Anything else (a propose_*, update_*, create_*, delete_* …) fails the test.
const LOOKUPS = new Set(["find_students", "get_student", "overdue_report", "student_account", "fees_overview", "list_assessments", "assessment_submissions", "gradebook", "results_overview"]);

describe("the assistant is look-only (D-162)", () => {
  test("every agent has lookups only: no tool that changes, creates or deletes anything", () => {
    for (const [id, a] of Object.entries(SPECIALISTS)) {
      const names = a.tools({ runId, log: async () => {} }).map((t) => t.name);
      assert.ok(names.length > 0, id);
      for (const n of names) assert.ok(LOOKUPS.has(n), `${id} has a non-lookup tool: ${n}`);
    }
  });

  test("an older suggestion can't be approved, and nothing changes", async () => {
    const s = await prisma.student.findFirstOrThrow({ where: { status: "ENROLLED" } });
    const p = await prisma.aiProposal.create({
      data: { runId, agent: "students", action: "change_status", params: { studentId: s.id, change: { status: "DEFERRED", reason: "test" } }, studentId: s.id, summary: "[test] legacy suggestion", why: "test why", before: "Enrolled", after: "Deferred" },
    });
    await rejects(approveProposal(p.id), "AI_READ_ONLY");
    assert.equal((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).status, "ENROLLED");
    assert.equal((await prisma.aiProposal.findUniqueOrThrow({ where: { id: p.id } })).status, "PENDING");

    // Dismissing it is still allowed (it changes nothing), and a dismissed one can't be decided again.
    const r = await rejectProposal(p.id, { reason: "test dismiss" }, staffId);
    assert.equal(r.status, "REJECTED");
    await rejects(rejectProposal(p.id, {}, staffId), "ALREADY_DECIDED");
  });
});

describe("plumbing", () => {
  test("tool results are cut when too long", () => {
    const s = toModelJson({ x: "a".repeat(50_000) });
    assert.ok(s.length < 13_000 && s.endsWith("narrower question]"));
  });

  test("asking is off without a key, and says why", async () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const row = await prisma.appSetting.findUnique({ where: { key: "ai" } });
    await prisma.appSetting.deleteMany({ where: { key: "ai" } });
    try {
      const st = await aiStatus();
      assert.equal(st.enabled, false);
      assert.equal(st.mode, "api"); // no setting yet = API key, as before D-093
      if (!st.enabled) assert.match(st.why, /API key/);
    } finally {
      if (row) await prisma.appSetting.create({ data: { key: row.key, value: row.value as object, updatedById: row.updatedById } });
      if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
    }
  });
});

describe("AI connection settings (D-093)", () => {
  let staffId: string;
  let row: Awaited<ReturnType<typeof prisma.appSetting.findUnique>>;
  before(async () => {
    staffId = (await prisma.staffUser.findFirstOrThrow()).id;
    row = await prisma.appSetting.findUnique({ where: { key: "ai" } });
    await prisma.appSetting.deleteMany({ where: { key: "ai" } });
  });
  after(async () => {
    await prisma.appSetting.deleteMany({ where: { key: "ai" } });
    if (row) await prisma.appSetting.create({ data: { key: row.key, value: row.value as object, updatedById: row.updatedById } });
    // audit_logs is append-only (DB trigger), so the test rows stay, like every other audit entry.
  });

  test("a saved API key is encrypted at rest, used, and never shown", async () => {
    const key = "sk-ant-test-0000000000000000000000000000-WXYZ";
    const view = await updateConnection({ action: "saveKey", apiKey: key }, staffId);
    assert.equal(view.keySource, "app");
    assert.equal(view.keyLast4, "WXYZ");
    assert.ok(!JSON.stringify(view).includes(key));
    const stored = JSON.stringify((await prisma.appSetting.findUniqueOrThrow({ where: { key: "ai" } })).value);
    assert.ok(!stored.includes(key) && !stored.includes("0000000000"), "key must not be stored in plain text");
    assert.equal((await getConnection()).apiKey, key);
    const audits = await prisma.auditLog.findMany({ where: { entityType: "app_setting", action: "ai.api_key_saved", actorId: staffId } });
    assert.ok(audits.length > 0 && audits.every((a) => !JSON.stringify(a.after).includes(key)));
  });

  test("switching the active connection is saved and audited", async () => {
    await updateConnection({ action: "mode", mode: "claude_code" }, staffId);
    assert.equal((await connectionView()).mode, "claude_code");
    assert.equal((await aiStatus()).mode, "claude_code");
    await updateConnection({ action: "mode", mode: "api" }, staffId);
    assert.equal((await connectionView()).mode, "api");
    const a = await prisma.auditLog.findFirst({ where: { action: "ai.connection_mode_changed", actorId: staffId }, orderBy: { occurredAt: "desc" } });
    assert.deepEqual(a?.after, { from: "claude_code", to: "api" });
  });

  test("a Claude Code token is refused as an API key, with a message that says where it goes (D-140)", () => {
    const r = updateSchema.safeParse({ action: "saveKey", apiKey: "sk-ant-oat01-0000000000000000000000000000-ABCD" });
    assert.equal(r.success, false);
    assert.equal(r.error?.issues[0]?.message, CLAUDE_TOKEN_NOT_API_KEY);
    assert.ok(CLAUDE_TOKEN_NOT_API_KEY.includes("Claude Code"));
    assert.equal(updateSchema.safeParse({ action: "saveKey", apiKey: "sk-ant-api03-0000000000000000000000000000-ABCD" }).success, true);
  });

  test("the Claude Code token field only takes a setup-token (D-142)", () => {
    const bad = updateSchema.safeParse({ action: "saveToken", token: "sk-ant-api03-0000000000000000000000000000-ABCD" });
    assert.equal(bad.success, false);
    assert.equal(bad.error?.issues[0]?.message, NOT_A_CLAUDE_TOKEN);
    assert.equal(updateSchema.safeParse({ action: "saveToken", token: "sk-ant-oat01-short" }).success, false);
    assert.equal(updateSchema.safeParse({ action: "saveToken", token: " sk-ant-oat01-0000000000000000000000000000-EFGH " }).success, true);
  });

  test("saving the Claude Code token writes it to .env, takes effect at once, and survives removing the API key (D-143)", async () => {
    // A scratch .env, so the real one is never touched. The process env must not mask what the file says.
    const dir = mkdtempSync(join(tmpdir(), "sms-env-"));
    const file = join(dir, ".env");
    writeFileSync(file, 'DATABASE_URL="x"\r\n# CLAUDE_CODE_OAUTH_TOKEN=""\r\nAI_ENABLED="true"\r\n');
    const prev = { file: process.env.APP_ENV_FILE, token: process.env.CLAUDE_CODE_OAUTH_TOKEN };
    process.env.APP_ENV_FILE = file;
    process.env.CLAUDE_CODE_OAUTH_TOKEN = "sk-ant-oat01-stale-token-from-process-start-ZZZZ";
    try {
      const token = "sk-ant-oat01-test_000000000000000000000000000-QRST";
      await updateConnection({ action: "saveKey", apiKey: "sk-ant-api03-test-00000000000000000000000-KEY1" }, staffId);
      const view = await updateConnection({ action: "saveToken", token }, staffId);
      const text = readFileSync(file, "utf8");
      assert.ok(text.includes(`CLAUDE_CODE_OAUTH_TOKEN="${token}"\r\n`), "replaces the commented example line, keeps CRLF");
      assert.equal(text.match(/CLAUDE_CODE_OAUTH_TOKEN/g)?.length, 1);
      assert.ok(text.startsWith('DATABASE_URL="x"') && text.includes('AI_ENABLED="true"'), "other settings untouched");
      assert.equal(view.tokenLast4, "QRST");
      assert.equal(view.claudeCode, true);
      assert.ok(!JSON.stringify(view).includes(token));
      assert.equal((await getConnection()).ccToken, token, "no restart: read from the file, not the stale process env");
      const stored = JSON.stringify((await prisma.appSetting.findUniqueOrThrow({ where: { key: "ai" } })).value);
      assert.ok(!stored.includes(token) && !stored.includes("ccTokenEnc"), "not kept in the database");
      // Removing one secret must not wipe the other.
      const afterKey = await updateConnection({ action: "removeKey" }, staffId);
      assert.equal(afterKey.tokenLast4, "QRST");
      assert.notEqual(afterKey.keySource, "app");
      // Remove = empty value, which beats the stale process env.
      const afterToken = await updateConnection({ action: "removeToken" }, staffId);
      assert.equal(afterToken.tokenLast4, null);
      assert.equal((await getConnection()).ccToken, null);
      assert.ok(readFileSync(file, "utf8").includes('CLAUDE_CODE_OAUTH_TOKEN=""'));
      const audits = await prisma.auditLog.findMany({ where: { entityType: "app_setting", action: { in: ["ai.claude_token_saved", "ai.claude_token_removed"] }, actorId: staffId } });
      assert.ok(audits.length >= 2 && audits.every((a) => !JSON.stringify(a.after).includes(token)));
    } finally {
      for (const [k, v] of [["APP_ENV_FILE", prev.file], ["CLAUDE_CODE_OAUTH_TOKEN", prev.token]] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test(".env writer refuses values that could inject other settings (D-143)", () => {
    const dir = mkdtempSync(join(tmpdir(), "sms-env-"));
    const file = join(dir, ".env");
    try {
      for (const bad of ['a"\nEVIL="1', "a b", "a$HOME", "a\n"]) assert.throws(() => writeEnvValue("X", bad, file));
      assert.equal(updateSchema.safeParse({ action: "saveToken", token: 'sk-ant-oat01-0000000000000000000000"\nEVIL=1' }).success, false);
      writeEnvValue("X", "one", file);
      writeEnvValue("X", "two", file);
      assert.equal(readFileSync(file, "utf8"), 'X="two"\n');
      assert.equal(readEnvValue("X", file), "two");
      assert.equal(readEnvValue("MISSING", file), undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("removing the saved key keeps the chosen mode", async () => {
    await updateConnection({ action: "mode", mode: "claude_code" }, staffId);
    const v = await updateConnection({ action: "removeKey" }, staffId);
    assert.equal(v.mode, "claude_code");
    assert.notEqual(v.keySource, "app");
  });
});

describe("follow-up questions (D-094)", () => {
  test("only the typed question is stored; the earlier task is linked and given to the agents", async () => {
    const staff = await prisma.staffUser.findFirstOrThrow();
    const parent = await prisma.aiRun.create({ data: { staffId: staff.id, question: "give me total student", status: "DONE", answer: "There are 11 students." } });
    const child = await prisma.aiRun.create({ data: { staffId: staff.id, question: "give me the list", followUpOfId: parent.id, status: "DONE" } });
    try {
      assert.equal(child.question, "give me the list");
      const p = promptFor(child.question, parent);
      assert.match(p, /earlier question was: "give me total student"/);
      assert.match(p, /There are 11 students\./);
      assert.match(p, /follow-up question now: give me the list$/);
      assert.equal(promptFor("plain question"), "plain question");
      assert.equal(questionSchema.safeParse({ question: "give me the list", followUpOf: "not-a-uuid" }).success, false);
    } finally {
      await prisma.aiRun.deleteMany({ where: { id: { in: [child.id, parent.id] } } });
    }
  });
});
