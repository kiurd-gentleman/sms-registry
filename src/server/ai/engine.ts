import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import { createSdkMcpServer, query, tool, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { z } from "zod";
import { aiConfig } from "@/lib/ai/config";
import type { AiMode } from "./connection";
import { openToolSession } from "./tool-bridge";

// One agent loop, two ways to reach Claude (D-093). Agents and the coordinator are written once against
// AgentTool; runAgent() turns them into Tool Runner tools (API key) or in-process MCP tools (Claude Code).

/** A tool an agent may call. `run` gets validated input and returns text for the model. */
export type AgentTool = { name: string; description: string; schema: z.ZodObject; run: (input: never) => Promise<string> };

export function agentTool<S extends z.ZodObject>(t: { name: string; description: string; schema: S; run: (input: z.infer<S>) => Promise<string> }): AgentTool {
  return t as unknown as AgentTool;
}

export type AgentRun = {
  system: string;
  prompt: string;
  tools: AgentTool[];
  maxTurns: number;
  effort: "low" | "medium" | "high";
  maxTokens: number;
};
export type AgentResult = { text: string; finished: boolean; usage: { input: number; output: number } };
export type Engine = { mode: AiMode; run: (r: AgentRun) => Promise<AgentResult>; friendlyError: (e: unknown) => string };

/** Credentials for each connection, as getConnection() returns them (never sent to the browser). */
export type EngineCreds = { apiKey: string | null; ccToken: string | null; codexApiKey: string | null; codexAccessToken: string | null };

/** The engine for the chosen connection (D-093, Codex D-144). */
export function engineFor(mode: AiMode, c: EngineCreds): Engine {
  if (mode === "claude_code") return claudeCodeEngine(c.ccToken);
  if (mode === "codex") return codexEngine(c);
  return apiEngine(c.apiKey);
}

// ── API key: Anthropic SDK Tool Runner (unchanged behaviour from D-087).
function apiEngine(apiKey: string | null): Engine {
  const client = new Anthropic({ apiKey: apiKey ?? undefined });
  return {
    mode: "api",
    async run(r) {
      const usage = { input: 0, output: 0 };
      const runner = client.beta.messages.toolRunner({
        model: aiConfig.model,
        max_tokens: r.maxTokens,
        max_iterations: r.maxTurns,
        output_config: { effort: r.effort },
        system: r.system,
        tools: r.tools.map((t) => betaZodTool({ name: t.name, description: t.description, inputSchema: t.schema, run: t.run as (i: unknown) => Promise<string> })) as BetaRunnableTool<unknown>[],
        messages: [{ role: "user", content: r.prompt }],
      });
      let last: Anthropic.Beta.Messages.BetaMessage | undefined;
      for await (const m of runner) {
        usage.input += m.usage.input_tokens + (m.usage.cache_read_input_tokens ?? 0) + (m.usage.cache_creation_input_tokens ?? 0);
        usage.output += m.usage.output_tokens;
        last = m;
      }
      const text = (last?.content ?? []).flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      return { text, finished: last?.stop_reason === "end_turn" && !!text, usage };
    },
    friendlyError: (e) =>
      e instanceof Anthropic.AuthenticationError ? "The AI service didn't accept the API key. Check it in Settings."
      : e instanceof Anthropic.APIError ? `The AI service returned an error (${e.status ?? "network"}). Please try again.`
      : "Something went wrong while working on this. Please try again.",
  };
}

// ── Claude Code: Claude Agent SDK, signed in with this computer's Claude Code login.
const SERVER = "registry";

/** Env for the Claude Code process: inherit PATH/HOME etc., but drop API credentials so its own sign-in is used. */
function claudeCodeEnv(ccToken: string | null) {
  const env: Record<string, string | undefined> = { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: "sms-registry/1.0" };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  // D-143: exactly the token .env has now. Without the delete, a token Docker passed in at start-up would keep
  // working after it was removed in Settings.
  if (ccToken) env.CLAUDE_CODE_OAUTH_TOKEN = ccToken;
  else delete env.CLAUDE_CODE_OAUTH_TOKEN;
  return env;
}

function claudeCodeEngine(ccToken: string | null): Engine {
  return {
    mode: "claude_code",
    async run(r) {
      const server = createSdkMcpServer({
        name: SERVER,
        version: "1.0.0",
        tools: r.tools.map((t) =>
          tool(t.name, t.description, t.schema.shape, async (args) => ({ content: [{ type: "text" as const, text: await (t.run as (i: unknown) => Promise<string>)(args) }] })),
        ),
      });
      const allowed = r.tools.map((t) => `mcp__${SERVER}__${t.name}`);
      const q = query({
        prompt: r.prompt,
        options: {
          model: aiConfig.model,
          systemPrompt: r.system,
          effort: r.effort,
          maxTurns: r.maxTurns,
          // Only our registry tools: no built-in Claude Code tools (no shell, files or web), no user/project
          // settings, no other MCP servers, nothing saved to disk. "dontAsk" refuses any tool not listed.
          tools: [],
          mcpServers: { [SERVER]: server },
          strictMcpConfig: true,
          allowedTools: allowed,
          permissionMode: "dontAsk",
          settingSources: [],
          persistSession: false,
          cwd: tmpdir(),
          env: claudeCodeEnv(ccToken),
        },
      });
      let text = "";
      for await (const m of q as AsyncIterable<SDKMessage>) {
        if (m.type === "assistant") {
          for (const b of m.message.content) if (b.type === "text" && b.text.trim()) text = b.text.trim();
        } else if (m.type === "result") {
          const usage = Object.values(m.modelUsage ?? {}).reduce(
            (a, u) => ({ input: a.input + u.inputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens, output: a.output + u.outputTokens }),
            { input: 0, output: 0 },
          );
          // D-143: Claude Code reports e.g. "Not logged in" as a result flagged is_error. That's a failure, not an
          // answer: throw, so the test shows it as an error and staff never get it as a reply to their question.
          if (m.subtype === "success" && m.is_error) throw new Error(m.result?.trim() || "Claude Code stopped with an error.");
          if (m.subtype === "success") return { text: m.result?.trim() || text, finished: !!(m.result?.trim() || text), usage };
          if (m.subtype === "error_max_turns") return { text, finished: false, usage };
          throw new Error(m.errors?.join("; ") || "Claude Code stopped with an error.");
        }
      }
      return { text, finished: false, usage: { input: 0, output: 0 } };
    },
    friendlyError: (e) => {
      const msg = e instanceof Error ? e.message : String(e);
      return /log ?in|sign ?in|auth|credential|401|403/i.test(msg)
        ? "Claude Code isn't signed in. Paste a token from `claude setup-token` under Claude Code in Settings, or switch to an API key."
        : "Claude Code couldn't finish this. Please try again.";
    },
  };
}

// ── Codex (D-144): OpenAI's Codex CLI through @openai/codex-sdk, with an OpenAI API key or a Codex access token
// (ChatGPT plan). The CLI is a separate program, so the registry tools reach it over MCP (/api/ai/mcp) with a
// per-run bearer token (tool-bridge.ts). Locked down like the Claude Code engine: no shell, no web search, no images,
// read-only sandbox in an empty temp folder, never asks for approval, and an env with ONLY what it needs (no
// DATABASE_URL, SESSION_SECRET or other keys from this server).
const TOOLS_TOKEN_VAR = "SMS_REGISTRY_TOOLS_TOKEN";
const toolsUrl = () => `${process.env.AI_TOOLS_URL || `http://127.0.0.1:${process.env.PORT || 3000}`}/api/ai/mcp`;

function codexEngine(c: EngineCreds): Engine {
  return {
    mode: "codex",
    async run(r) {
      const session = r.tools.length ? openToolSession(r.tools) : null;
      // Fresh, empty CODEX_HOME and working folder per run: no saved config, sessions or files from anywhere else.
      const home = await mkdtemp(join(tmpdir(), "sms-codex-home-"));
      const work = await mkdtemp(join(tmpdir(), "sms-codex-cwd-"));
      try {
        const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: home, CODEX_HOME: home, LANG: "C.UTF-8" };
        if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot; // Windows needs it to start programs
        if (!c.codexApiKey && c.codexAccessToken) env.CODEX_ACCESS_TOKEN = c.codexAccessToken;
        if (session) env[TOOLS_TOKEN_VAR] = session.token;
        // Loaded only when Codex is used (ESM-only package; keeps it out of every other code path).
        const { Codex } = await import("@openai/codex-sdk");
        const codex = new Codex({
          apiKey: c.codexApiKey ?? undefined, // SDK passes it as CODEX_API_KEY; wins over the access token
          env,
          config: {
            web_search: "disabled",
            features: { shell_tool: false, unified_exec: false, view_image: false, apps: false, multi_agent: false, hooks: false, memories: false },
            ...(session && {
              mcp_servers: {
                registry: { url: toolsUrl(), bearer_token_env_var: TOOLS_TOKEN_VAR, enabled_tools: r.tools.map((t) => t.name), required: true, tool_timeout_sec: 120 },
              },
            }),
          },
        });
        const thread = codex.startThread({
          ...(aiConfig.codexModel && { model: aiConfig.codexModel }),
          workingDirectory: work,
          skipGitRepoCheck: true,
          sandboxMode: "read-only",
          approvalPolicy: "never",
          networkAccessEnabled: false,
          webSearchMode: "disabled",
          modelReasoningEffort: r.effort,
        });
        // Codex has no separate system prompt in the SDK: the instructions go first in the turn.
        const turn = await thread.run([r.system, "---", r.prompt].join("\n\n"), { signal: AbortSignal.timeout(10 * 60_000) });
        const text = turn.finalResponse.trim();
        return { text, finished: !!text, usage: { input: turn.usage?.input_tokens ?? 0, output: turn.usage?.output_tokens ?? 0 } };
      } finally {
        session?.close();
        // Windows can keep Codex's files locked for a moment after it exits: retry, and never let clean-up hide the real result.
        await Promise.all([home, work].map((d) => rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})));
      }
    },
    friendlyError: (e) => {
      const msg = e instanceof Error ? e.message : String(e);
      return /401|403|unauthori[sz]ed|api.?key|access.?token|log ?in|sign ?in|auth/i.test(msg)
        ? "Codex didn't accept the API key or access token. Check it under Codex in Settings."
        : /429|rate.?limit|quota|usage limit/i.test(msg)
          ? "Codex is over its usage limit right now. Please try again later."
          : "Codex couldn't finish this. Please try again.";
    },
  };
}

/** Smallest possible round trip, for the Settings "Test connection" button. */
export async function testEngine(engine: Engine): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  try {
    const r = await engine.run({ system: "Reply with exactly: OK", prompt: "Connection test.", tools: [], maxTurns: 1, effort: "low", maxTokens: 64 });
    return r.text ? { ok: true, reply: r.text.slice(0, 80) } : { ok: false, error: "No reply came back." };
  } catch (e) {
    console.error("[agentic] connection test failed", e);
    return { ok: false, error: engine.friendlyError(e) };
  }
}
