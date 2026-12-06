import { spawn } from "node:child_process";

export type RunResult = { code: number; out: string; ms: number; timedOut: boolean };

/** Run a command (no shell for git; shell for npm/npx on Windows). Output is capped. */
export function run(cmd: string, args: string[], opts: { cwd: string; timeoutMs?: number; shell?: boolean; env?: NodeJS.ProcessEnv; signal?: AbortSignal }): Promise<RunResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(cmd, args, { cwd: opts.cwd, shell: opts.shell ?? false, env: opts.env ?? process.env, windowsHide: true });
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
