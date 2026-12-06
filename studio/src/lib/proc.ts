import { spawn } from "node:child_process";
import path from "node:path";

export type RunResult = { code: number; out: string; ms: number; timedOut: boolean };

/**
 * Environment for anything Studio starts in a build folder (D-097). Studio itself runs under `next dev`, so its
 * process has NODE_ENV=development and Next's internal variables; passed on, they make `next build` in the build
 * folder refuse to run. Strip them, plus API credentials, which checks don't need (agentEnv() adds the chosen one).
 */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of Object.keys(env)) {
    if (k === "NODE_ENV" || k === "NEXT_RUNTIME" || k === "TURBOPACK" || k.startsWith("__NEXT") || k.startsWith("NEXT_PRIVATE")) delete env[k];
  }
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

/** Deepest folder containing both paths (e.g. D:\personal\test for the repo and ../sms-wt/<slug>). */
export function commonRoot(a: string, b: string) {
  const pa = path.resolve(a).split(path.sep), pb = path.resolve(b).split(path.sep);
  let i = 0;
  while (i < pa.length && i < pb.length && (process.platform === "win32" ? pa[i].toLowerCase() === pb[i].toLowerCase() : pa[i] === pb[i])) i++;
  return pa.slice(0, i).join(path.sep) || path.sep;
}

/** cleanEnv() for a build folder: also tells next.config.ts where Turbopack's root is, so the linked node_modules compiles (D-097). */
export function buildFolderEnv(worktree: string, repoDir: string): NodeJS.ProcessEnv {
  return { ...cleanEnv(), STUDIO_TURBOPACK_ROOT: commonRoot(worktree, repoDir) };
}

/** Run a command (no shell for git; shell for npm/npx on Windows). Output is capped. */
export function run(cmd: string, args: string[], opts: { cwd: string; timeoutMs?: number; shell?: boolean; env?: NodeJS.ProcessEnv; signal?: AbortSignal }): Promise<RunResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(cmd, args, { cwd: opts.cwd, shell: opts.shell ?? false, env: opts.env ?? cleanEnv(), windowsHide: true });
    let out = "";
    const take = (d: Buffer) => { if (out.length < 200_000) out += d.toString(); };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    let timedOut = false;
    const kill = () => { try { child.kill(); } catch {} };
    const timer = setTimeout(() => { timedOut = true; kill(); }, opts.timeoutMs ?? 10 * 60_000);
    opts.signal?.addEventListener("abort", kill, { once: true });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: code ?? 1, out, ms: Date.now() - started, timedOut }); });
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: 1, out: String(e), ms: Date.now() - started, timedOut }); });
  });
}

export async function git(cwd: string, ...args: string[]) {
  const r = await run("git", args, { cwd, timeoutMs: 120_000 });
  if (r.code !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.out.trim().slice(0, 500)}`);
  return r.out;
}
