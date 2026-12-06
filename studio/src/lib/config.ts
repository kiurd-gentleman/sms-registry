import fs from "node:fs";
import path from "node:path";

// Where everything lives. Dev Studio sits in <repo>/studio; it works on <repo> and never on itself.
export const STUDIO_DIR = process.cwd().endsWith("studio") ? process.cwd() : path.resolve(process.cwd(), "studio");
export const REPO_DIR = path.resolve(STUDIO_DIR, "..");
export const DATA_DIR = path.join(STUDIO_DIR, ".data");

export type Guardrails = {
  baseBranch: string;
  worktreesDir: string;
  docsDir: string;
  model: string;
  maxBuildsAtOnce: number;
  limits: { minutes: number; costUsd: number; fixAttempts: number };
  edit: { allow: string[]; block: string[] };
  commands: { allow: string[]; allowWithTestDb: string[]; block: string[] };
};

/** Read <repo>/.devstudio.json every time, so edits apply to the next build without a restart. */
export function guardrails(): Guardrails {
  const raw = JSON.parse(fs.readFileSync(path.join(REPO_DIR, ".devstudio.json"), "utf8"));
  return raw as Guardrails;
}

export const worktreesDir = () => path.resolve(REPO_DIR, guardrails().worktreesDir);
export const docsDir = () => path.resolve(REPO_DIR, guardrails().docsDir);

/** Optional separate database for builds (STUDIO_TEST_DATABASE_URL in studio/.env.local). Without it, DB tests and migrations are off. */
export const testDatabaseUrl = () => process.env.STUDIO_TEST_DATABASE_URL || null;

export type AiStatus = { ready: boolean; how: string };
export function aiStatus(): AiStatus {
  if (process.env.ANTHROPIC_API_KEY) return { ready: true, how: "API key (ANTHROPIC_API_KEY in studio/.env.local)" };
  return { ready: true, how: "Your Claude Code sign-in on this computer (no API key set). If builds fail to start, add ANTHROPIC_API_KEY to studio/.env.local." };
}
