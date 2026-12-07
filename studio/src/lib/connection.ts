import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { DATA_DIR, REPO_DIR, guardrails } from "./config";
import { buildFolderEnv, cleanEnv } from "./proc";

// How Dev Studio's agents reach Claude (D-096), same choice as the Registry's AI assistant (D-093):
// "api" = an Anthropic API key, "claude_code" = this computer's Claude Code sign-in. Studio is local-only and has
// no database, so the choice lives in studio/.data/connection.json (git-ignored). A saved key is AES-256-GCM
// encrypted with a random key in studio/.data/secret.key, so the settings file alone never shows it.

export type Mode = "api" | "claude_code";
type Stored = { mode?: Mode; apiKeyEnc?: string; apiKeyLast4?: string };

const FILE = () => path.join(DATA_DIR, "connection.json");
const KEY_FILE = () => path.join(DATA_DIR, "secret.key");

function read(): Stored {
  try {
    return JSON.parse(fs.readFileSync(FILE(), "utf8")) as Stored;
  } catch {
    return {};
  }
}
function write(s: Stored) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE());
}

function secret(): Buffer {
  try {
    const k = Buffer.from(fs.readFileSync(KEY_FILE(), "utf8").trim(), "base64");
    if (k.length === 32) return k;
  } catch {}
  const k = randomBytes(32);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(KEY_FILE(), k.toString("base64"), { mode: 0o600 });
  return k;
}
function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}
function decrypt(enc: string): string | null {
  try {
    const [iv, tag, data] = enc.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", secret(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Server-only: the active mode and the usable API key. */
function current() {
  const s = read();
  const saved = s.apiKeyEnc ? decrypt(s.apiKeyEnc) : null;
  const env = process.env.ANTHROPIC_API_KEY || null;
  // No choice saved yet: keep the old behaviour (key in .env.local → API key, otherwise Claude Code).
  const mode: Mode = s.mode ?? (env ? "api" : "claude_code");
  return { mode, apiKey: saved ?? env, keySource: saved ? ("app" as const) : env ? ("env" as const) : null, keyLast4: saved ? s.apiKeyLast4 ?? null : env ? env.slice(-4) : null };
}

/**
 * Claude Code token (D-143): CLAUDE_CODE_OAUTH_TOKEN from the repo's .env, read on every use, so a token saved in the
 * Registry's AI Settings (which writes .env) reaches Studio without a restart. Empty value = none; no line = the
 * environment Studio was started with.
 */
export function claudeCodeToken(): string | null {
  let fromFile: string | undefined;
  try {
    const m = fs.readFileSync(path.join(REPO_DIR, ".env"), "utf8").match(/^[ \t]*(?:export[ \t]+)?CLAUDE_CODE_OAUTH_TOKEN[ \t]*=[ \t]*([^\r\n]*)$/m);
    if (m) fromFile = m[1].trim().replace(/^"([^"]*)".*$|^'([^']*)'.*$/, "$1$2");
  } catch {
    // no .env: use the environment
  }
  return (fromFile ?? process.env.CLAUDE_CODE_OAUTH_TOKEN) || null;
}

export function claudeCodeSignedIn(): boolean | null {
  if (claudeCodeToken()) return true;
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), ".claude");
  if (fs.existsSync(path.join(dir, ".credentials.json"))) return true;
  return process.platform === "darwin" ? null : false;
}

export type ConnectionView = { mode: Mode; keySource: "app" | "env" | null; keyLast4: string | null; claudeCode: boolean | null; model: string };
export function connectionView(): ConnectionView {
  const c = current();
  return { mode: c.mode, keySource: c.keySource, keyLast4: c.keyLast4, claudeCode: claudeCodeSignedIn(), model: guardrails().model };
}

export type AiStatus = { ready: boolean; how: string };
export function aiStatus(): AiStatus {
  const c = current();
  if (c.mode === "api") return c.apiKey ? { ready: true, how: `API key (${c.keySource === "app" ? "saved in Settings" : "ANTHROPIC_API_KEY in studio/.env.local"})` } : { ready: false, how: "API key chosen, but no key saved. Add one in Settings, or switch to Claude Code." };
  return claudeCodeSignedIn() === false
    ? { ready: false, how: "Claude Code chosen, but it isn't signed in on this computer. Run claude in a terminal and sign in, or switch to an API key in Settings." }
    : { ready: true, how: "Your Claude Code sign-in on this computer" };
}

/**
 * Environment for an agent's Claude Code process. Claude Code mode removes API credentials so the sign-in is used;
 * API key mode passes the chosen key. Throws if the chosen connection can't work.
 */
export function agentEnv(worktree?: string): Record<string, string | undefined> {
  const c = current();
  // cleanEnv(): no NODE_ENV / Next internals from Studio's own server, so commands agents run behave normally (D-097).
  const env: Record<string, string | undefined> = { ...(worktree ? buildFolderEnv(worktree, REPO_DIR) : cleanEnv()), CLAUDE_AGENT_SDK_CLIENT_APP: "sms-dev-studio/0.1" };
  if (c.mode === "api") {
    if (!c.apiKey) throw new Error("API key chosen in Settings, but no key is saved.");
    env.ANTHROPIC_API_KEY = c.apiKey;
  } else {
    // D-143: the token from .env right now, not the one Studio was started with.
    const token = claudeCodeToken();
    if (token) env.CLAUDE_CODE_OAUTH_TOKEN = token;
    else delete env.CLAUDE_CODE_OAUTH_TOKEN;
  }
  return env;
}

export type Update = { action: "mode"; mode: Mode } | { action: "saveKey"; apiKey: string } | { action: "removeKey" };
export function updateConnection(u: Update): ConnectionView {
  const s = read();
  if (u.action === "mode") {
    if (u.mode !== "api" && u.mode !== "claude_code") throw new Error("Unknown connection.");
    write({ ...s, mode: u.mode });
  } else if (u.action === "saveKey") {
    const k = String(u.apiKey ?? "").trim();
    if (k.length < 20 || /\s/.test(k) || k.length > 300) throw new Error("That doesn't look like a full API key.");
    // D-140: a Claude Code token (`claude setup-token`) is not an API key; saved here it only fails later.
    if (k.startsWith("sk-ant-oat")) throw new Error("This is a Claude Code sign-in token (from `claude setup-token`), not an API key. Save it in the Registry's AI assistant → Settings → Claude Code (it goes to .env), and choose Claude Code here.");
    write({ ...s, mode: s.mode ?? current().mode, apiKeyEnc: encrypt(k), apiKeyLast4: k.slice(-4) });
  } else {
    write({ mode: s.mode ?? current().mode });
  }
  return connectionView();
}

/** One tiny request through the active connection, with no tools. */
export async function testConnection(): Promise<{ ok: boolean; text: string }> {
  try {
    const q = query({
      prompt: "Connection test. Reply with exactly: OK",
      options: { model: guardrails().model, tools: [], maxTurns: 1, settingSources: [], persistSession: false, permissionMode: "dontAsk", cwd: DATA_DIR, env: agentEnv() },
    });
    for await (const m of q as AsyncIterable<SDKMessage>) {
      if (m.type === "result") {
        if (m.subtype === "success" && !m.is_error && m.result?.trim()) return { ok: true, text: `Working. Claude replied “${m.result.trim().slice(0, 40)}”.` };
        return { ok: false, text: m.subtype === "success" ? m.result || "No reply." : m.errors?.join("; ") || "Claude stopped with an error." };
      }
    }
    return { ok: false, text: "No reply came back." };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, text: /log ?in|sign ?in|auth|credential|401|403/i.test(msg) ? "Not signed in, or the key was refused." : msg.slice(0, 200) };
  }
}
