import path from "node:path";
import type { Guardrails } from "./config";

// Guardrails (D-089). Every tool call an agent makes passes through decide(). Pure function: unit-tested.

export type Role = "planner" | "coder" | "tester" | "docs";
export type Decision = { allow: true } | { allow: false; why: string };

export const ROLE_TOOLS: Record<Role, string[]> = {
  planner: ["Read", "Glob", "Grep"],
  coder: ["Read", "Glob", "Grep", "Edit", "Write", "Bash", "TodoWrite"],
  tester: ["Read", "Glob", "Grep", "Edit", "Write", "Bash", "TodoWrite"],
  docs: ["Read", "Glob", "Grep", "Edit", "Write"],
};

/** Glob → RegExp: `**` any depth, `*` within one path segment. */
export function globToRegex(glob: string) {
  const re = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\/?/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${re}$`);
}

const matchAny = (rel: string, globs: string[]) => globs.some((g) => globToRegex(g).test(rel));

/** Path relative to the worktree with forward slashes, or null if it is outside it. */
export function relInside(worktree: string, p: string): string | null {
  const abs = path.resolve(worktree, p);
  const rel = path.relative(worktree, abs).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return rel === "" ? "" : null;
  return rel;
}

const SECRET = /(^|\/)\.env(\.(?!example$)[^/]*)?$/;

export function canEdit(rel: string, g: Guardrails, ctx: { existingMigrations: string[] }): Decision {
  const block = g.edit.block.filter((b) => !b.startsWith("!"));
  const unblock = g.edit.block.filter((b) => b.startsWith("!")).map((b) => b.slice(1));
  if (matchAny(rel, block) && !matchAny(rel, unblock)) return { allow: false, why: `${rel} is blocked by .devstudio.json` };
  const m = rel.match(/^prisma\/migrations\/([^/]+)\//);
  if (m && ctx.existingMigrations.includes(m[1])) return { allow: false, why: `Migration ${m[1]} is already applied; add a new migration instead.` };
  if (!matchAny(rel, g.edit.allow)) return { allow: false, why: `${rel} is outside the folders agents may change.` };
  return { allow: true };
}

const SHELL_META = /[;&|<>`]|\$\(|\r|\n/;
const cmdMatch = (cmd: string, pattern: string) => globToRegex(pattern.replace(/\//g, "\u0001")).test(cmd.replace(/\//g, "\u0001"));

export function canRun(command: string, g: Guardrails, ctx: { testDb: boolean; allowMigration: boolean }): Decision {
  const cmd = command.trim().replace(/\s+/g, " ");
  if (SHELL_META.test(cmd)) return { allow: false, why: "One plain command at a time: no ; && | > < or $( )." };
  if (g.commands.block.some((p) => cmdMatch(cmd, p))) return { allow: false, why: `"${cmd}" is blocked by .devstudio.json.` };
  if (g.commands.allow.some((p) => cmdMatch(cmd, p))) return { allow: true };
  if (g.commands.allowWithTestDb.some((p) => cmdMatch(cmd, p))) {
    if (!ctx.testDb) return { allow: false, why: "No test database is set, so migrations can't run. Write the migration file; Studio checks it later." };
    if (!ctx.allowMigration) return { allow: false, why: "This build was started without permission to change the database." };
    return { allow: true };
  }
  return { allow: false, why: `"${cmd}" isn't on the list of allowed commands.` };
}

export function decide(
  role: Role, tool: string, input: Record<string, unknown>,
  ctx: { worktree: string; g: Guardrails; existingMigrations: string[]; testDb: boolean; allowMigration: boolean },
): Decision {
  if (!ROLE_TOOLS[role].includes(tool)) return { allow: false, why: `The ${role} can't use ${tool}.` };
  if (tool === "TodoWrite") return { allow: true };
  if (tool === "Bash") return canRun(String(input.command ?? ""), ctx.g, ctx);

  const raw = (input.file_path ?? input.notebook_path ?? input.path ?? ".") as string;
  const rel = relInside(ctx.worktree, String(raw));
  if (rel === null) return { allow: false, why: "Only files inside this build's copy of the code." };
  if (SECRET.test(rel)) return { allow: false, why: "Secrets files (.env) are off limits." };
  if (tool === "Read" || tool === "Glob" || tool === "Grep") return { allow: true };
  if (tool === "Edit" || tool === "Write") {
    if (role === "docs" && !rel.startsWith(".studio/docs/") && rel !== "README.md") return { allow: false, why: "The docs agent only edits docs." };
    return canEdit(rel, ctx.g, ctx);
  }
  return { allow: false, why: `${tool} isn't allowed.` };
}

/*
 * Codex (D-148) has no per-action hook, so its file changes are checked AFTER each step against the same rules as
 * decide(). Pure: given what changed in the build folder during one step, which changes break the rules.
 */
export type FileChangeKind = "A" | "M" | "D";
export function checkChangedFiles(
  role: Role,
  changes: { rel: string; kind: FileChangeKind }[],
  ctx: { g: Guardrails; existingMigrations: string[] },
): { rel: string; why: string }[] {
  const out: { rel: string; why: string }[] = [];
  for (const c of changes) {
    const rel = c.rel.split("\\").join("/");
    let why: string | null = null;
    if (role === "planner") why = "The planner may not change files.";
    else if (SECRET.test(rel)) why = "Secrets files (.env) are off limits.";
    else if (role === "docs" && !rel.startsWith(".studio/docs/") && rel !== "README.md") why = "The docs agent only edits docs.";
    else {
      const d = canEdit(rel, ctx.g, ctx);
      if (!d.allow) why = d.why;
    }
    if (why) out.push({ rel, why });
  }
  return out;
}
