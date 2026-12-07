import "dotenv/config";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { agentTool } from "@/server/ai/engine";
import { openToolSession, toolsForToken } from "@/server/ai/tool-bridge";
import { aiStatus, connectionView, NOT_A_CODEX_TOKEN, NOT_AN_OPENAI_KEY, updateConnection, updateSchema } from "@/server/ai/connection";
import { POST as mcp } from "@/app/api/ai/mcp/route";

// Codex connection (D-144): credentials in .env, and the MCP tool bridge the Codex CLI uses.

const rpc = (token: string | null, body: object) =>
  mcp(
    new Request("http://127.0.0.1:3000/api/ai/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
    }),
  );

describe("Codex tool bridge (D-144)", () => {
  const calls: string[] = [];
  const lookup = agentTool({
    name: "find_student",
    description: "Find a student by number",
    schema: z.object({ number: z.string() }),
    run: async (i) => {
      calls.push(i.number);
      return `Found ${i.number}`;
    },
  });

  test("no token, a wrong token and a closed session are all refused (401)", async () => {
    const s = openToolSession([lookup]);
    assert.equal((await rpc(null, { method: "tools/list" })).status, 401);
    assert.equal((await rpc("x".repeat(43), { method: "tools/list" })).status, 401);
    s.close();
    assert.equal((await rpc(s.token, { method: "tools/list" })).status, 401);
    assert.equal(toolsForToken(s.token), null);
  });

  test("a run's token lists exactly that run's tools and calls them with validated input", async () => {
    const s = openToolSession([lookup]);
    try {
      const init = await rpc(s.token, { method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
      assert.equal(init.status, 200);
      const list = await (await rpc(s.token, { method: "tools/list" })).json();
      assert.deepEqual(list.result.tools.map((t: { name: string }) => t.name), ["find_student"]);
      const ok = await (await rpc(s.token, { method: "tools/call", params: { name: "find_student", arguments: { number: "SMS-2025-0001" } } })).json();
      assert.equal(ok.result.content[0].text, "Found SMS-2025-0001");
      const bad = await (await rpc(s.token, { method: "tools/call", params: { name: "find_student", arguments: { number: 42 } } })).json();
      assert.ok(bad.result?.isError || bad.error, "invalid input is refused");
      assert.deepEqual(calls, ["SMS-2025-0001"], "the tool only ran for valid input");
    } finally {
      s.close();
    }
  });

  test("each run gets its own token and only its own tools", () => {
    const a = openToolSession([lookup]);
    const b = openToolSession([]);
    try {
      assert.notEqual(a.token, b.token);
      assert.ok(a.token.length >= 43, "256-bit token");
      assert.equal(toolsForToken(b.token)?.length, 0);
    } finally {
      a.close();
      b.close();
    }
  });
});

describe("Codex credentials (D-144)", () => {
  let staffId: string;
  let row: Awaited<ReturnType<typeof prisma.appSetting.findUnique>>;
  const dir = mkdtempSync(join(tmpdir(), "sms-env-"));
  const file = join(dir, ".env");
  const prev = { file: process.env.APP_ENV_FILE, key: process.env.CODEX_API_KEY, token: process.env.CODEX_ACCESS_TOKEN };
  before(async () => {
    staffId = (await prisma.staffUser.findFirstOrThrow()).id;
    row = await prisma.appSetting.findUnique({ where: { key: "ai" } });
    writeFileSync(file, 'DATABASE_URL="x"\n');
    process.env.APP_ENV_FILE = file;
    delete process.env.CODEX_API_KEY;
    delete process.env.CODEX_ACCESS_TOKEN;
  });
  after(async () => {
    await prisma.appSetting.deleteMany({ where: { key: "ai" } });
    if (row) await prisma.appSetting.create({ data: { key: row.key, value: row.value as object, updatedById: row.updatedById } });
    for (const [k, v] of [["APP_ENV_FILE", prev.file], ["CODEX_API_KEY", prev.key], ["CODEX_ACCESS_TOKEN", prev.token]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(dir, { recursive: true, force: true });
  });

  test("only an OpenAI key goes in the key field, only a token in the token field", () => {
    const key = (k: string) => updateSchema.safeParse({ action: "saveCodexKey", key: k });
    const tok = (t: string) => updateSchema.safeParse({ action: "saveCodexToken", token: t });
    assert.equal(key("sk-proj-0000000000000000000000000000").success, true);
    assert.equal(key("sk-ant-api03-000000000000000000000000").error?.issues[0]?.message, NOT_AN_OPENAI_KEY);
    assert.equal(key('sk-000000000000000000000"\nEVIL=1').success, false);
    assert.equal(tok("eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl").success, true);
    assert.equal(tok("sk-proj-0000000000000000000000000000").error?.issues[0]?.message, NOT_A_CODEX_TOKEN);
    assert.equal(tok("abc def ghi jkl mno pqr stu").success, false);
  });

  test("choosing Codex needs a key or token; saving one to .env switches it on without a restart", async () => {
    await updateConnection({ action: "mode", mode: "codex" }, staffId);
    const off = await aiStatus();
    assert.equal(off.enabled, false);

    const token = "eyJhbGciOiJSUzI1NiJ9.test-token.WXYZ";
    let v = await updateConnection({ action: "saveCodexToken", token }, staffId);
    assert.equal(v.codexTokenLast4, "WXYZ");
    assert.equal((await aiStatus()).enabled, true);
    assert.ok(readFileSync(file, "utf8").includes(`CODEX_ACCESS_TOKEN="${token}"`));
    assert.ok(!JSON.stringify(v).includes(token), "never sent back to the browser");

    v = await updateConnection({ action: "saveCodexKey", key: "sk-proj-test-0000000000000000000000-KEY9" }, staffId);
    assert.equal(v.codexKeyLast4, "KEY9");
    v = await updateConnection({ action: "removeCodexKey" }, staffId);
    assert.equal(v.codexKeyLast4, null);
    assert.equal(v.codexTokenLast4, "WXYZ", "removing the key keeps the token");
    v = await updateConnection({ action: "removeCodexToken" }, staffId);
    assert.equal(v.codexTokenLast4, null);
    assert.equal((await aiStatus()).enabled, false);
    assert.equal((await connectionView()).mode, "codex");

    const audits = await prisma.auditLog.findMany({ where: { actorId: staffId, action: { startsWith: "ai.codex_" } }, orderBy: { occurredAt: "desc" }, take: 4 });
    assert.equal(audits.length, 4);
    assert.ok(audits.every((a) => !JSON.stringify(a.after).includes(token)));
  });
});
