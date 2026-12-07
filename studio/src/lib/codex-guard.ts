import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Guardrails } from "./config";
import { checkChangedFiles, type FileChangeKind, type Role } from "./guard";
import { cleanEnv, run } from "./proc";

/*
 * After-step guardrails for Codex (D-148). Before a step: snapshot the build folder into a git tree using a private,
 * temporary index (the build's real index and commits are untouched), plus the bytes of any .env files (git ignores
 * them). After the step: list exactly what that step changed, check it with checkChangedFiles(), and put every
 * disallowed change back from the snapshot. Files git ignores (build output, caches) are not checked, except .env.
 */
export type StepSnapshot = { tree: string; secrets: Map<string, Buffer | null> };

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", ".turbo"]);
const SECRET_FILE = /^\.env(\..+)?$/;

async function gitWith(worktree: string, index: string, ...args: string[]) {
  const r = await run("git", args, { cwd: worktree, timeoutMs: 120_000, env: { ...cleanEnv(), GIT_INDEX_FILE: index } });
  if (r.code !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.out.trim().slice(0, 300)}`);
  return r.out.trim();
}

/** Tree of every non-ignored file as it is right now. */
async function treeNow(worktree: string) {
  const index = path.join(tmpdir(), `studio-guard-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.idx`);
  try {
    await gitWith(worktree, index, "add", "-A", "--", ".", ":(exclude).studio/docs-original");
    return await gitWith(worktree, index, "write-tree");
  } finally {
    fs.rmSync(index, { force: true });
  }
}

/** .env-style files anywhere in the folder (outside node_modules etc.): path → bytes. */
function secretFiles(worktree: string) {
  const out = new Map<string, Buffer | null>();
  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(abs, depth + 1);
      } else if (SECRET_FILE.test(e.name) && e.name !== ".env.example") {
        out.set(path.relative(worktree, abs).split(path.sep).join("/"), fs.readFileSync(abs));
      }
    }
  };
  walk(worktree, 0);
  return out;
}

export async function beginStep(worktree: string): Promise<StepSnapshot> {
  return { tree: await treeNow(worktree), secrets: secretFiles(worktree) };
}

const hash = (b: Buffer | null | undefined) => (b ? createHash("sha256").update(b).digest("hex") : "none");

/** Check one step's changes; undo the ones the guardrails don't allow. Returns what was undone and why. */
export async function endStep(worktree: string, before: StepSnapshot, role: Role, ctx: { g: Guardrails; existingMigrations: string[] }) {
  const after = await treeNow(worktree);
  const changes: { rel: string; kind: FileChangeKind }[] = [];
  if (after !== before.tree) {
    const index = path.join(tmpdir(), `studio-guard-diff-${process.pid}-${Date.now()}.idx`);
    try {
      const out = await gitWith(worktree, index, "diff-tree", "-r", "--no-renames", "--name-status", before.tree, after);
      for (const line of out.split("\n").filter(Boolean)) {
        const [k, ...p] = line.split("\t");
        changes.push({ kind: (k[0] as FileChangeKind) ?? "M", rel: p.join("\t") });
      }
    } finally {
      fs.rmSync(index, { force: true });
    }
  }
  const nowSecrets = secretFiles(worktree);
  for (const rel of new Set([...before.secrets.keys(), ...nowSecrets.keys()])) {
    if (hash(before.secrets.get(rel)) !== hash(nowSecrets.get(rel))) changes.push({ rel, kind: before.secrets.has(rel) ? (nowSecrets.has(rel) ? "M" : "D") : "A" });
  }

  const violations = checkChangedFiles(role, changes, ctx);
  for (const v of violations) {
    const abs = path.join(worktree, v.rel);
    const kind = changes.find((c) => c.rel === v.rel)?.kind;
    if (before.secrets.has(v.rel)) {
      fs.writeFileSync(abs, before.secrets.get(v.rel)!); // put the original .env back
    } else if (kind === "A") {
      fs.rmSync(abs, { force: true });
    } else {
      // Restore the file exactly as it was before this step (from the snapshot tree, not from HEAD).
      const index = path.join(tmpdir(), `studio-guard-restore-${process.pid}-${Date.now()}.idx`);
      try {
        await gitWith(worktree, index, "restore", `--source=${before.tree}`, "--worktree", "--", v.rel);
      } finally {
        fs.rmSync(index, { force: true });
      }
    }
  }
  return { changes, violations };
}
