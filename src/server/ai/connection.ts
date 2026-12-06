import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { aiConfig } from "@/lib/ai/config";

// How the AI assistant reaches Claude (D-093). Staff pick one in Settings; the active one is used for every
// question. "api" = Anthropic API key (saved here encrypted, or ANTHROPIC_API_KEY in .env). "claude_code" =
// the Claude Code sign-in of the computer the server runs on (Claude Agent SDK). Stored in app_settings["ai"].

export type AiMode = "api" | "claude_code";
export const AI_MODES: Record<AiMode, string> = { api: "API key", claude_code: "Claude Code" };

const KEY = "ai";
const stored = z.object({
  mode: z.enum(["api", "claude_code"]).default("api"),
  apiKeyEnc: z.string().optional(),
  apiKeyLast4: z.string().optional(),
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
  return {
    mode: s.mode,
    apiKey: saved ?? env,
    keySource: saved ? ("app" as const) : env ? ("env" as const) : null,
    keyLast4: saved ? (s.apiKeyLast4 ?? null) : env ? env.slice(-4) : null,
    savedKeyUnreadable: !!s.apiKeyEnc && !saved,
  };
}

/** Best guess whether Claude Code is signed in on this computer (macOS keeps it in the Keychain, so we can't see it there). */
export function claudeCodeSignedIn(): boolean | null {
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return true;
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
  if (c.mode === "claude_code" && claudeCodeSignedIn() === false) {
    return { enabled: false, mode: c.mode, why: "Claude Code isn't signed in on the server computer. Run `claude` there and sign in, or switch to an API key in Settings." };
  }
  return { enabled: true, mode: c.mode, model: aiConfig.model };
}

/** What the Settings page may show: no key, only where it comes from and its last 4 characters. */
export async function connectionView() {
  const c = await getConnection();
  return { mode: c.mode, keySource: c.keySource, keyLast4: c.keyLast4, savedKeyUnreadable: c.savedKeyUnreadable, claudeCode: claudeCodeSignedIn(), model: aiConfig.model };
}

export const updateSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mode"), mode: z.enum(["api", "claude_code"]) }),
  z.object({ action: z.literal("saveKey"), apiKey: z.string().trim().min(20, "That doesn't look like a full API key.").max(300).regex(/^\S+$/, "The key can't contain spaces.") }),
  z.object({ action: z.literal("removeKey") }),
]);

export async function updateConnection(input: z.infer<typeof updateSchema>, staffId: string) {
  const s = await read();
  if (input.action === "mode") {
    if (s.mode !== input.mode) await write({ ...s, mode: input.mode }, staffId, "ai.connection_mode_changed", { from: s.mode, to: input.mode });
  } else if (input.action === "saveKey") {
    await write({ ...s, apiKeyEnc: encrypt(input.apiKey), apiKeyLast4: input.apiKey.slice(-4) }, staffId, "ai.api_key_saved", { last4: input.apiKey.slice(-4) });
  } else if (s.apiKeyEnc) {
    await write({ mode: s.mode }, staffId, "ai.api_key_removed", {});
  }
  return connectionView();
}
