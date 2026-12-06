import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { REPO_DIR, docsDir, guardrails, testDatabaseUrl } from "./config";
import { git, run } from "./proc";

// All git work is done by Studio itself, never by an agent (agents can't commit, merge or push).

export async function repoState() {
  const g = guardrails();
  const branch = (await git(REPO_DIR, "rev-parse", "--abbrev-ref", "HEAD")).trim();
  const sha = (await git(REPO_DIR, "rev-parse", "--short", "HEAD")).trim();
  const status = (await git(REPO_DIR, "status", "--porcelain")).split("\n").filter(Boolean);
  return { branch, sha, baseBranch: g.baseBranch, onBase: branch === g.baseBranch, dirty: status.length, dirtyFiles: status.slice(0, 30) };
}

export function existingMigrations(dir: string) {
  try {
    return fs.readdirSync(path.join(dir, "prisma", "migrations")).filter((f) => !f.endsWith(".toml"));
  } catch {
    return [];
  }
}

/** New worktree + branch from the base branch, linked node_modules, a safe .env and a copy of docs/. */
export async function createWorktree(slug: string, worktree: string, branch: string) {
  const g = guardrails();
  fs.mkdirSync(path.dirname(worktree), { recursive: true });
  await git(REPO_DIR, "worktree", "add", "-b", branch, worktree, g.baseBranch);
  const baseSha = (await git(worktree, "rev-parse", "HEAD")).trim();
  // Share the main checkout's packages (a junction needs no admin rights on Windows).
  fs.symlinkSync(path.join(REPO_DIR, "node_modules"), path.join(worktree, "node_modules"), "junction");
  // A .env with no real secrets: the test database (or a placeholder) and a throwaway session secret.
  const db = testDatabaseUrl() ?? "postgresql://no-test-database@127.0.0.1:1/none";
  fs.writeFileSync(path.join(worktree, ".env"), [
    `# Written by Dev Studio for build ${slug}. Not the real .env.`,
    `DATABASE_URL="${db}"`,
    `SESSION_SECRET="${randomBytes(32).toString("base64url")}"`,
    `DEMO_MODE="true"`, `DB_POOL_MAX=1`,
    `APP_CURRENCY="GBP"`, `APP_TIMEZONE="Europe/London"`, `APP_LOCALE="en-GB"`, `UPLOAD_DIR="./uploads"`,
  ].join("\n") + "\n");
  // Docs live outside the repo, so each build edits its own copy; Studio copies changes back on merge.
  const copy = path.join(worktree, ".studio", "docs");
  fs.mkdirSync(copy, { recursive: true });
  for (const f of fs.readdirSync(docsDir())) {
    const src = path.join(docsDir(), f);
    if (fs.statSync(src).isFile() && /\.(md|html)$/.test(f)) fs.copyFileSync(src, path.join(copy, f));
  }
  fs.mkdirSync(path.join(worktree, ".studio", "docs-original"), { recursive: true });
  for (const f of fs.readdirSync(copy)) fs.copyFileSync(path.join(copy, f), path.join(worktree, ".studio", "docs-original", f));
  const gen = await run("npx", ["prisma", "generate"], { cwd: worktree, shell: true, timeoutMs: 180_000 });
  return { baseSha, prismaOk: gen.code === 0, prismaOut: gen.out };
}

/** Never committed from a build folder, whatever the branch's .gitignore says: Studio’s own docs copy. squashMerge also refuses a branch with .env files. */
const KEEP_OUT = [":(exclude).studio"]; // .env* and node_modules are already ignored by the repo; naming them here makes git exit 1

export async function commitAll(worktree: string, message: string) {
  await git(worktree, "add", "-A", "--", ".", ...KEEP_OUT);
  const staged = (await git(worktree, "diff", "--cached", "--name-only")).trim();
  if (!staged) return false;
  await git(worktree, "-c", "user.name=Dev Studio", "-c", "user.email=dev-studio@localhost", "commit", "-q", "-m", message);
  return true;
}

export type FileChange = { status: string; path: string; add: number; del: number };

/** Changes on the branch since it was created, plus anything not yet committed. */
export async function changes(worktree: string, baseSha: string): Promise<FileChange[]> {
  await git(worktree, "add", "-A", "--intent-to-add", "--", ".", ...KEEP_OUT).catch(() => {});
  const num = (await git(worktree, "diff", "--numstat", baseSha, "--", ".", ...KEEP_OUT)).split("\n").filter(Boolean);
  const st = new Map((await git(worktree, "diff", "--name-status", baseSha, "--", ".", ...KEEP_OUT)).split("\n").filter(Boolean).map((l) => { const [s, ...p] = l.split("\t"); return [p.at(-1)!, s[0]]; }));
  return num.map((l) => {
    const [a, d, p] = l.split("\t");
    return { status: st.get(p) ?? "M", path: p, add: Number(a) || 0, del: Number(d) || 0 };
  });
}

export async function fileDiff(worktree: string, baseSha: string, file: string) {
  if (file.includes("..")) return "";
  return git(worktree, "diff", baseSha, "--", file);
}

/** Docs that differ from the snapshot taken when the build started. */
export function docChanges(worktree: string) {
  const a = path.join(worktree, ".studio", "docs-original");
  const b = path.join(worktree, ".studio", "docs");
  if (!fs.existsSync(b)) return [];
  return fs.readdirSync(b).filter((f) => {
    const before = fs.existsSync(path.join(a, f)) ? fs.readFileSync(path.join(a, f), "utf8") : null;
    return before !== fs.readFileSync(path.join(b, f), "utf8");
  }).map((f) => {
    const before = fs.existsSync(path.join(a, f)) ? fs.readFileSync(path.join(a, f), "utf8").split("\n") : [];
    const after = fs.readFileSync(path.join(b, f), "utf8").split("\n");
    const added = after.filter((l) => !before.includes(l));
    return { file: f, added: added.slice(0, 40), addedCount: added.length };
  });
}

const g0 = () => guardrails().baseBranch;

/** Squash the branch into the base branch of the main checkout. Refuses if the main checkout has uncommitted work. */
export async function squashMerge(worktree: string, branch: string, title: string) {
  const st = await repoState();
  if (!st.onBase) throw new Error(`The main checkout is on ${st.branch}, not ${st.baseBranch}. Switch back first.`);
  if (st.dirty) throw new Error(`The main checkout has ${st.dirty} uncommitted change(s). Commit or stash them first, so the merge can't mix with your own work.`);
  await commitAll(worktree, `${title}: final`);
  const leaked = (await git(worktree, "diff", "--name-only", `${g0()}...${branch}`)).split("\n").filter((f) => /^(\.studio\/|\.env($|\.(?!example$)))/.test(f));
  if (leaked.length) throw new Error(`Refusing to merge: the branch contains files that must stay out of main (${leaked.slice(0, 5).join(", ")}).`);
  const m = await run("git", ["merge", "--squash", branch], { cwd: REPO_DIR });
  if (m.code !== 0) {
    await run("git", ["merge", "--abort"], { cwd: REPO_DIR });
    await run("git", ["reset", "--merge"], { cwd: REPO_DIR });
    throw new Error(`Merge conflict, nothing was changed: ${m.out.slice(0, 400)}`);
  }
  await git(REPO_DIR, "commit", "-q", "-m", `${title}\n\nBuilt with Dev Studio (branch ${branch}).`);
  // Copy changed docs back to the real docs folder.
  const copied: string[] = [];
  for (const d of docChanges(worktree)) {
    fs.copyFileSync(path.join(worktree, ".studio", "docs", d.file), path.join(docsDir(), d.file));
    copied.push(d.file);
  }
  return { sha: (await git(REPO_DIR, "rev-parse", "--short", "HEAD")).trim(), docs: copied };
}

export async function removeWorktree(worktree: string, branch: string) {
  // Unlink the node_modules junction first, and stop if that fails: removing the folder must never
  // walk through the link into the main checkout's real packages.
  const link = path.join(worktree, "node_modules");
  if (fs.existsSync(link)) {
    if (!fs.lstatSync(link).isSymbolicLink()) throw new Error("node_modules in the build folder is not a link; remove the build folder by hand.");
    fs.unlinkSync(link);
  }
  await run("git", ["worktree", "remove", "--force", worktree], { cwd: REPO_DIR });
  await run("git", ["branch", "-D", branch], { cwd: REPO_DIR });
  await run("git", ["worktree", "prune"], { cwd: REPO_DIR });
}
