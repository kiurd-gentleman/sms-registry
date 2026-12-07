import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { codexCreds } from "./connection";

/*
 * One Codex turn for Dev Studio (D-148), via @openai/codex-sdk (the Codex CLI). Used by the build agents and the
 * Settings test. Lock-down: no network, no web search, no images/apps/sub-agents/hooks/memories, never asks for
 * approval, a fresh empty CODEX_HOME per run (no config or sessions from this machine), and no AI credentials in the
 * environment except its own. Codex has no per-action permission hook, so Studio's guardrails are checked on the
 * files it changed AFTER each step (guard.ts checkChangedFiles) instead of before each action.
 */
export type CodexEvent = { kind: "command" | "edit" | "error"; text: string; code?: string };
export type CodexRun = {
  prompt: string;
  /** The build folder; null = an empty temp folder (connection test). */
  workingDirectory: string | null;
  /** read-only: may read and run commands, can't write. workspace-write: may write inside workingDirectory only. */
  sandbox: "read-only" | "workspace-write";
  effort: "low" | "medium" | "high";
  env?: Record<string, string | undefined>;
  signal?: AbortSignal;
  onEvent?: (e: CodexEvent) => void;
};

const STRIP = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN", "CODEX_API_KEY", "CODEX_ACCESS_TOKEN", "OPENAI_API_KEY"];

export async function codexRun(o: CodexRun): Promise<{ text: string; tokens: number }> {
  const x = codexCreds();
  if (!x.apiKey && !x.accessToken) throw new Error("OpenAI Codex is chosen, but there's no OpenAI API key or Codex access token. Add one in Settings.");
  const home = await mkdtemp(path.join(tmpdir(), "studio-codex-home-"));
  const temp = o.workingDirectory ? null : await mkdtemp(path.join(tmpdir(), "studio-codex-cwd-"));
  try {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.env ?? { PATH: process.env.PATH, HOME: home, SystemRoot: process.env.SystemRoot })) {
      if (v !== undefined && !STRIP.includes(k)) env[k] = v;
    }
    env.CODEX_HOME = home;
    if (!x.apiKey && x.accessToken) env.CODEX_ACCESS_TOKEN = x.accessToken;

    const { Codex } = await import("@openai/codex-sdk"); // ESM-only, loaded only when Codex is used
    const codex = new Codex({
      apiKey: x.apiKey ?? undefined, // passed as CODEX_API_KEY; wins over the access token
      env,
      config: { web_search: "disabled", features: { view_image: false, apps: false, multi_agent: false, hooks: false, memories: false } },
    });
    const thread = codex.startThread({
      ...(x.model && { model: x.model }),
      workingDirectory: o.workingDirectory ?? temp!,
      skipGitRepoCheck: true,
      sandboxMode: o.sandbox,
      approvalPolicy: "never",
      networkAccessEnabled: false,
      webSearchMode: "disabled",
      modelReasoningEffort: o.effort,
    });
    const { events } = await thread.runStreamed(o.prompt, { signal: o.signal });
    let text = "";
    let tokens = 0;
    for await (const e of events) {
      if (e.type === "item.completed") {
        const it = e.item;
        if (it.type === "agent_message" && it.text.trim()) text = it.text.trim();
        else if (it.type === "command_execution") o.onEvent?.({ kind: "command", text: `Ran ${it.command}${it.exit_code ? ` (exit ${it.exit_code})` : ""}` });
        else if (it.type === "file_change") for (const c of it.changes) o.onEvent?.({ kind: "edit", text: `${c.kind === "add" ? "Wrote" : c.kind === "delete" ? "Deleted" : "Edited"} ${rel(o.workingDirectory, c.path)}` });
        else if (it.type === "error") o.onEvent?.({ kind: "error", text: it.message });
      } else if (e.type === "turn.completed") {
        tokens = e.usage.input_tokens + e.usage.output_tokens;
      } else if (e.type === "turn.failed") {
        throw new Error(e.error.message);
      } else if (e.type === "error") {
        throw new Error(e.message);
      }
    }
    return { text, tokens };
  } finally {
    // Windows can keep Codex's files locked for a moment after it exits: retry, and never let clean-up hide the real result.
    await Promise.all([home, temp].filter((d): d is string => !!d).map((d) => rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})));
  }
}

const rel = (root: string | null, p: string) => (root ? path.relative(root, path.resolve(root, p)).replace(/\\/g, "/") : p);
