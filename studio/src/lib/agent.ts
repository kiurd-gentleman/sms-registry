import fs from "node:fs";
import path from "node:path";
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { REPO_DIR, guardrails, testDatabaseUrl } from "./config";
import { agentEnv, connectionView } from "./connection";
import { beginStep, endStep } from "./codex-guard";
import { buildFolderEnv } from "./proc";
import { existingMigrations } from "./git";
import { ROLE_TOOLS, decide, relInside, type Role } from "./guard";
import { addEvent, type Build } from "./store";

// One agent turn-loop through the Claude Agent SDK, in the build's own folder, with Studio's guardrails.
// User/project settings are NOT loaded (settingSources: []), so nothing on this machine can widen permissions.

const MAX_TURNS: Record<Role, number> = { planner: 30, coder: 90, tester: 50, docs: 30 };

/** Project rules for every agent: the workspace CLAUDE.md hard constraints + where docs live in this build. */
function projectRules() {
  let rules = "";
  try {
    const md = fs.readFileSync(path.resolve(REPO_DIR, "..", "CLAUDE.md"), "utf8");
    const i = md.indexOf("## Hard constraints");
    rules = i >= 0 ? md.slice(i) : "";
  } catch {}
  return `You are working on SMS Registry (Next.js App Router, Prisma 7, PostgreSQL, Tailwind/shadcn, zod, node:test via tsx).
${rules}
- Follow the existing patterns: business rules in src/server/*.ts, routes wrap them with handle()/requireStaff(), zod schemas next to the server function, money as Prisma Decimal, audit() inside the same transaction.
- Project docs for this build are in .studio/docs/ (DECISIONS.md uses ids D-###; PROGRESS.md is overwritten, kept short). Never edit .env files.
- You cannot commit, merge or push; Dev Studio does git. Run one plain command at a time (no ; && | >).
${testDatabaseUrl() ? "- A separate test database is configured; `npx prisma migrate dev --name <x>` is allowed if the build permits database changes." : "- There is NO test database: do not run migrations or DB tests. Write migration SQL files by hand in a new prisma/migrations/<timestamp>_<name>/ folder if needed."}`;
}

export type AgentResult = { text: string; costUsd: number; ok: boolean; error?: string };

export async function runAgent(b: Build, role: Role, prompt: string, opts: { signal: AbortSignal; budgetUsd: number }): Promise<AgentResult> {
  if (connectionView().mode === "codex") return runCodexAgent(b, role, prompt, opts);
  const g = guardrails();
  const migrations = existingMigrations(b.worktree);
  const abort = new AbortController();
  opts.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const q = query({
    prompt,
    options: {
      cwd: b.worktree,
      model: g.model,
      tools: ROLE_TOOLS[role],
      settingSources: [],
      permissionMode: "default",
      maxTurns: MAX_TURNS[role],
      maxBudgetUsd: Math.max(0.2, opts.budgetUsd),
      abortController: abort,
      systemPrompt: { type: "preset", preset: "claude_code", append: projectRules() },
      env: agentEnv(b.worktree), // API key or Claude Code sign-in, as chosen in Settings (D-096)
      canUseTool: async (tool, input) => {
        const d = decide(role, tool, input, { worktree: b.worktree, g, existingMigrations: migrations, testDb: !!testDatabaseUrl(), allowMigration: b.allowMigration });
        if (d.allow) return { behavior: "allow", updatedInput: input };
        addEvent(b.id, { agent: role, kind: "error", text: `Blocked: ${tool}`, meta: d.why });
        return { behavior: "deny", message: d.why };
      },
    },
  });

  let text = "";
  let costUsd = 0;
  try {
    for await (const m of q as AsyncIterable<SDKMessage>) {
      if (m.type === "assistant") {
        for (const block of m.message.content) {
          if (block.type === "text" && block.text.trim()) text = block.text.trim();
          if (block.type === "tool_use") logToolUse(b, role, block.name, block.input as Record<string, unknown>);
        }
      } else if (m.type === "result") {
        costUsd = m.total_cost_usd ?? 0;
        if (m.subtype === "success") return { text: m.result?.trim() || text, costUsd, ok: !m.is_error, error: m.is_error ? m.result : undefined };
        const why = m.subtype === "error_max_budget_usd" ? "Cost limit reached." : m.subtype === "error_max_turns" ? "Step limit reached." : (m.errors?.join("; ") || "The agent stopped with an error.");
        return { text, costUsd, ok: false, error: why };
      }
    }
  } catch (e) {
    if (opts.signal.aborted) return { text, costUsd, ok: false, error: "Stopped." };
    return { text, costUsd, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  return { text, costUsd, ok: !!text, error: text ? undefined : "The agent finished without an answer." };
}

function logToolUse(b: Build, role: Role, tool: string, input: Record<string, unknown>) {
  const rel = (p: unknown) => relInside(b.worktree, String(p ?? "")) ?? String(p);
  if (tool === "Edit" || tool === "Write") {
    const s = String(input.new_string ?? input.content ?? "");
    addEvent(b.id, { agent: role, kind: "edit", text: `${tool === "Write" ? "Wrote" : "Edited"} ${rel(input.file_path)}`, code: s.split("\n").slice(0, 12).join("\n") });
  } else if (tool === "Bash") {
    addEvent(b.id, { agent: role, kind: "command", text: `Ran ${String(input.command ?? "")}` });
  }
}

/*
 * The same agent step through OpenAI Codex (D-148). Planner: read-only sandbox. Others: may write only inside the build
 * folder. No network. Codex can't be asked before each action, so the files it changed are checked against the same
 * guardrails right after the step and anything not allowed is put back (codex-guard.ts). Cost isn't reported in
 * dollars by Codex, so the spend limit can't apply; the time limit and fix attempts still do.
 */
async function runCodexAgent(b: Build, role: Role, prompt: string, opts: { signal: AbortSignal }): Promise<AgentResult> {
  const g = guardrails();
  const migrations = existingMigrations(b.worktree);
  const before = await beginStep(b.worktree);
  const { codexRun } = await import("./codex");
  let text = "";
  let error: string | undefined;
  try {
    const r = await codexRun({
      prompt: `${projectRules()}
- ${role === "planner" ? "Read only: don't change any files." : role === "docs" ? "Only edit files in .studio/docs/ and README.md." : "Only change files inside this folder that the project allows; never touch .env files."} There is no network access.

${prompt}`,
      workingDirectory: b.worktree,
      sandbox: role === "planner" ? "read-only" : "workspace-write",
      effort: role === "planner" ? "high" : "medium",
      env: buildFolderEnv(b.worktree, REPO_DIR),
      signal: opts.signal,
      onEvent: (e) => addEvent(b.id, { agent: role, kind: e.kind, text: e.text }),
    });
    text = r.text;
  } catch (e) {
    error = opts.signal.aborted ? "Stopped." : e instanceof Error ? e.message : String(e);
  }
  const { violations } = await endStep(b.worktree, before, role, { g, existingMigrations: migrations });
  if (violations.length) {
    for (const v of violations) addEvent(b.id, { agent: role, kind: "error", text: `Undone: ${v.rel}`, meta: v.why });
    return { text, costUsd: 0, ok: false, error: `Codex changed ${violations.length} file${violations.length === 1 ? "" : "s"} the guardrails don't allow; ${violations.length === 1 ? "it was" : "they were"} put back. ${violations[0].why}` };
  }
  if (error) return { text, costUsd: 0, ok: false, error };
  return { text, costUsd: 0, ok: !!text, error: text ? undefined : "The agent finished without an answer." };
}
