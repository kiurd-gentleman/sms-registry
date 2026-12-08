import { randomBytes, timingSafeEqual } from "node:crypto";
import type { AgentTool } from "./engine";

/*
 * Tool bridge for Codex (D-144). Claude runs the registry tools in-process; the Codex CLI is a separate program and
 * can only reach tools over MCP. For each agent run we open a short-lived session: a random 256-bit bearer token
 * that maps to exactly that run's tools (the same read-only lookups the Claude agents get; D-162: no write tools). The
 * Codex process gets the token in its env and calls /api/ai/mcp with it. Unknown or expired token → 401.
 * Kept on globalThis so Next's dev reloads don't lose open sessions.
 */
type Session = { tools: AgentTool[]; expires: number };
const store = globalThis as unknown as { __smsToolSessions?: Map<string, Session> };
const sessions = (store.__smsToolSessions ??= new Map());

const TTL_MS = 15 * 60 * 1000; // longer than any single agent run

export function openToolSession(tools: AgentTool[]) {
  const token = randomBytes(32).toString("base64url");
  sessions.set(token, { tools, expires: Date.now() + TTL_MS });
  return { token, close: () => sessions.delete(token) };
}

/** The tools for a bearer token, or null. Constant-time compare so the token can't be guessed by timing. */
export function toolsForToken(token: string | null): AgentTool[] | null {
  if (!token) return null;
  const now = Date.now();
  const given = Buffer.from(token);
  for (const [k, s] of sessions) {
    if (s.expires < now) {
      sessions.delete(k);
      continue;
    }
    const key = Buffer.from(k);
    if (key.length === given.length && timingSafeEqual(key, given)) return s.tools;
  }
  return null;
}
