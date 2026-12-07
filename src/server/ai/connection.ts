import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { aiConfig } from "@/lib/ai/config";
import { readEnvValue, writeEnvValue } from "@/lib/env-file";
import { AppError } from "@/lib/errors";

// How the AI assistant reaches Claude (D-093). Staff pick one in Settings; the active one is used for every
// question. "api" = Anthropic API key (saved here encrypted, or ANTHROPIC_API_KEY in .env). "claude_code" =
// the Claude Code sign-in of the computer the server runs on (Claude Agent SDK). Stored in app_settings["ai"].

export type AiMode = "api" | "claude_code" | "codex";
export const AI_MODES: Record<AiMode, string> = { api: "API key", claude_code: "Claude Code", codex: "Codex" };
const MODES = ["api", "claude_code", "codex"] as const;

const KEY = "ai";
const stored = z.object({
  mode: z.enum(MODES).default("api"),
  apiKeyEnc: z.string().optional(),
  apiKeyLast4: z.string().optional(),
  /** Old place for the Claude Code token (D-142). Since D-143 it lives in .env; this is only cleared, never read. */
  ccTokenEnc: z.string().optional(),
  ccTokenLast4: z.string().optional(),
});
type Stored = z.infer<typeof stored>;

async function read(): Promise<Stored> {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  const parsed = stored.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : { mode: "api" };
}

async function write(next: Stored, staffId: string, action: string, after: Record<string, unknown>) {
  await prisma.$transaction(async (tx) => {
    await tx.appSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: next, updatedById: staffId }, update: { value: next, updatedById: staffId } });
    // Audit never holds the key itself, only what changed.
    await audit(tx, { actorType: "STAFF", actorId: staffId, entityType: "app_setting", entityId: KEY, action, after });
  });
}

// ── API key at rest: AES-256-GCM, key derived from SESSION_SECRET (rotating that secret means saving the key again).
function cryptoKey() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET is missing or too short.");
  return Buffer.from(hkdfSync("sha256", s, "sms-app-settings", "ai-api-key", 32));
}
function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cryptoKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}
function decrypt(enc: string): string | null {
  try {
    const [iv, tag, data] = enc.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", cryptoKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null; // wrong SESSION_SECRET or damaged value: treat as no saved key
  }
}

/** Server-only view of the connection, including the usable API key. Never send this to the browser. */
export async function getConnection() {
  const s = await read();
  const saved = s.apiKeyEnc ? decrypt(s.apiKeyEnc) : null;
  const env = process.env.ANTHROPIC_API_KEY || null;
  const token = claudeCodeToken();
  return {
    mode: s.mode,
    apiKey: saved ?? env,
    keySource: saved ? ("app" as const) : env ? ("env" as const) : null,
    keyLast4: saved ? (s.apiKeyLast4 ?? null) : env ? env.slice(-4) : null,
    savedKeyUnreadable: !!s.apiKeyEnc && !saved,
    /** Claude Code token (D-143): CLAUDE_CODE_OAUTH_TOKEN, read from .env on every call. */
    ccToken: token,
    tokenLast4: token ? token.slice(-4) : null,
    /** Codex (D-144): OpenAI API key and/or Codex access token, from .env on every call. The key wins if both are set. */
    codexApiKey: envSecret(CODEX_KEY_VAR),
    codexAccessToken: envSecret(CODEX_TOKEN_VAR),
  };
}

const CODEX_KEY_VAR = "CODEX_API_KEY";
const CODEX_TOKEN_VAR = "CODEX_ACCESS_TOKEN";
/** A secret kept in .env: the file's line if there is one ("" = none), else the process environment. */
function envSecret(name: string): string | null {
  return (readEnvValue(name) ?? process.env[name]) || null;
}

/**
 * The Claude Code token, read from the .env FILE each time (D-143), so saving it in Settings or editing .env takes
 * effect without a restart. A line with an empty value means "no token" (removed in Settings). No line at all →
 * whatever the process was started with (e.g. Docker passing it in).
 */
export function claudeCodeToken(): string | null {
  return envSecret(TOKEN_VAR);
}
const TOKEN_VAR = "CLAUDE_CODE_OAUTH_TOKEN";

/**
 * Best guess whether Claude Code is signed in on this computer (macOS keeps it in the Keychain, so we can't see it there).
 * `hasToken`: a token is saved in Settings or set in .env (D-142).
 */
export function claudeCodeSignedIn(hasToken = !!claudeCodeToken()): boolean | null {
  if (hasToken) return true;
  const dir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  if (existsSync(join(dir, ".credentials.json"))) return true;
  return process.platform === "darwin" ? null : false;
}

export type AiStatus = { enabled: true; mode: AiMode; model: string } | { enabled: false; mode: AiMode; why: string };

export async function aiStatus(): Promise<AiStatus> {
  const c = await getConnection();
  if (process.env.AI_ENABLED === "false") return { enabled: false, mode: c.mode, why: "Switched off by the administrator (AI_ENABLED=false)." };
  if (c.mode === "api" && !c.apiKey) {
    return { enabled: false, mode: c.mode, why: c.savedKeyUnreadable ? "The saved API key can't be read any more (the server secret changed). Save it again in Settings." : "No API key yet. Add one in AI assistant → Settings." };
  }
  if (c.mode === "claude_code" && claudeCodeSignedIn(!!c.ccToken) === false) {
    return { enabled: false, mode: c.mode, why: "Claude Code isn't signed in. Paste a token from `claude setup-token` in AI assistant → Settings, or switch to an API key." };
  }
  if (c.mode === "codex" && !c.codexApiKey && !c.codexAccessToken) {
    return { enabled: false, mode: c.mode, why: "Codex has no OpenAI API key or Codex access token yet. Add one under Codex in AI assistant → Settings." };
  }
  return { enabled: true, mode: c.mode, model: c.mode === "codex" ? (aiConfig.codexModel ?? "Codex default model") : aiConfig.model };
}

/** What the Settings page may show: no key, only where it comes from and its last 4 characters. */
export async function connectionView() {
  const c = await getConnection();
  return {
    mode: c.mode, keySource: c.keySource, keyLast4: c.keyLast4, savedKeyUnreadable: c.savedKeyUnreadable,
    claudeCode: claudeCodeSignedIn(!!c.ccToken), tokenLast4: c.tokenLast4,
    codexKeyLast4: c.codexApiKey?.slice(-4) ?? null, codexTokenLast4: c.codexAccessToken?.slice(-4) ?? null,
    model: aiConfig.model, codexModel: aiConfig.codexModel ?? null,
  };
}

export const CLAUDE_TOKEN_NOT_API_KEY =
  "This is a Claude Code sign-in token (from `claude setup-token`), not an API key. Choose Claude Code above and paste it there. API keys come from console.anthropic.com.";
export const NOT_A_CLAUDE_TOKEN =
  "That isn't a Claude Code token. Run `claude setup-token` in a terminal on your computer and paste the token it prints (it starts with sk-ant-oat). For an API key, choose API key above.";

export const NOT_AN_OPENAI_KEY =
  "That isn't an OpenAI API key. Keys come from platform.openai.com and start with sk- (Anthropic keys go under API key, Claude Code tokens under Claude Code).";
export const NOT_A_CODEX_TOKEN =
  "That doesn't look like a Codex access token. Paste the access token for your ChatGPT plan (letters, digits, dots, dashes); an OpenAI API key (sk-…) goes in the API key field above.";

export const updateSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mode"), mode: z.enum(MODES) }),
  z.object({
    action: z.literal("saveKey"),
    apiKey: z.string().trim().min(20, "That doesn't look like a full API key.").max(300).regex(/^\S+$/, "The key can't contain spaces.")
      // D-140: a Claude Code token (`claude setup-token`) is not an API key; saved here it only fails later.
      .refine((k) => !k.startsWith("sk-ant-oat"), CLAUDE_TOKEN_NOT_API_KEY),
  }),
  z.object({ action: z.literal("removeKey") }),
  z.object({
    action: z.literal("saveToken"),
    // Strict charset: the value is written into .env, so it may only be a token (D-143).
    token: z.string().trim().max(500).regex(/^\S+$/, "The token can't contain spaces.").refine((t) => /^sk-ant-oat[A-Za-z0-9_-]{20,}$/.test(t), NOT_A_CLAUDE_TOKEN),
  }),
  z.object({ action: z.literal("removeToken") }),
  // Codex (D-144). Strict charsets: both values are written into .env.
  z.object({
    action: z.literal("saveCodexKey"),
    key: z.string().trim().max(500).refine((k) => /^sk-[A-Za-z0-9_-]{20,}$/.test(k) && !k.startsWith("sk-ant-"), NOT_AN_OPENAI_KEY),
  }),
  z.object({ action: z.literal("removeCodexKey") }),
  z.object({
    action: z.literal("saveCodexToken"),
    token: z.string().trim().max(8000).refine((t) => /^[A-Za-z0-9._-]{20,}$/.test(t) && !t.startsWith("sk-"), NOT_A_CODEX_TOKEN),
  }),
  z.object({ action: z.literal("removeCodexToken") }),
]);

function saveEnvSecret(name: string, value: string) {
  try {
    writeEnvValue(name, value);
  } catch (e) {
    throw new AppError(500, "ENV_NOT_WRITABLE", `Couldn't save to the server's .env file (${e instanceof Error ? e.message : "write failed"}). Add ${name} to .env by hand instead.`);
  }
}

export async function updateConnection(input: z.infer<typeof updateSchema>, staffId: string) {
  const s = await read();
  if (input.action === "mode") {
    if (s.mode !== input.mode) await write({ ...s, mode: input.mode }, staffId, "ai.connection_mode_changed", { from: s.mode, to: input.mode });
  } else if (input.action === "saveKey") {
    await write({ ...s, apiKeyEnc: encrypt(input.apiKey), apiKeyLast4: input.apiKey.slice(-4) }, staffId, "ai.api_key_saved", { last4: input.apiKey.slice(-4) });
  } else if (input.action === "removeKey") {
    if (s.apiKeyEnc) await write({ ...s, apiKeyEnc: undefined, apiKeyLast4: undefined }, staffId, "ai.api_key_removed", {});
  } else if (input.action === "saveCodexKey" || input.action === "removeCodexKey" || input.action === "saveCodexToken" || input.action === "removeCodexToken") {
    // D-144: Codex credentials live in .env like the Claude Code token (D-143): saved = value, removed = "".
    const isKey = input.action === "saveCodexKey" || input.action === "removeCodexKey";
    const value = input.action === "saveCodexKey" ? input.key : input.action === "saveCodexToken" ? input.token : "";
    saveEnvSecret(isKey ? CODEX_KEY_VAR : CODEX_TOKEN_VAR, value);
    const what = isKey ? "codex_api_key" : "codex_access_token";
    await write(s, staffId, `ai.${what}_${value ? "saved" : "removed"}`, value ? { last4: value.slice(-4), where: ".env" } : { where: ".env" });
  } else {
    // D-143: the token goes to .env (CLAUDE_CODE_OAUTH_TOKEN). Removing writes an empty value, which means "none"
    // for both the app and Dev Studio, even when Docker started them with an older token.
    const value = input.action === "saveToken" ? input.token : "";
    saveEnvSecret(TOKEN_VAR, value);
    // Audit holds the last 4 only; any copy left in the database by D-142 is cleared.
    await write({ ...s, ccTokenEnc: undefined, ccTokenLast4: undefined }, staffId, input.action === "saveToken" ? "ai.claude_token_saved" : "ai.claude_token_removed", input.action === "saveToken" ? { last4: value.slice(-4), where: ".env" } : { where: ".env" });
  }
  return connectionView();
}
