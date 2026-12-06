import { REPO_DIR, testDatabaseUrl } from "./config";
import { buildFolderEnv, run } from "./proc";
import type { Check } from "./store";

const tail = (s: string, n = 4000) => (s.length > n ? `…${s.slice(-n)}` : s);

function summarize(name: string, code: number, out: string) {
  if (code === 0) {
    if (name === "Tests") { const m = out.match(/ℹ pass (\d+)/); const t = out.match(/ℹ tests (\d+)/); return m && t ? `${m[1]} / ${t[1]} passing` : "passing"; }
    return "clean";
  }
  if (name === "Tests") { const f = out.match(/ℹ fail (\d+)/); return f ? `${f[1]} failing` : "failed"; }
  if (name === "Typecheck") { const n = (out.match(/error TS\d+/g) ?? []).length; return n ? `${n} type error${n > 1 ? "s" : ""}` : "failed"; }
  if (name === "Lint") { const m = out.match(/(\d+) problems?/); return m ? `${m[1]} problem(s)` : "failed"; }
  return "failed";
}

/** The same checks a reviewer would run, in the build's own folder. Tests need a separate test database. */
export async function runChecks(worktree: string, signal?: AbortSignal, onStep?: (name: string) => void): Promise<Check[]> {
  const steps: [string, string[]][] = [
    ["Typecheck", ["run", "typecheck"]],
    ["Lint", ["run", "lint"]],
    ["Tests", ["test"]],
    ["Build", ["run", "build"]],
  ];
  const out: Check[] = [];
  for (const [name, args] of steps) {
    if (signal?.aborted) break;
    if (name === "Tests" && !testDatabaseUrl()) {
      out.push({ name, ok: null, summary: "skipped: no test database (Settings)" });
      continue;
    }
    onStep?.(name);
    const r = await run("npm", args, { cwd: worktree, shell: true, timeoutMs: 15 * 60_000, signal, env: buildFolderEnv(worktree, REPO_DIR) });
    out.push({ name, ok: r.code === 0, summary: r.timedOut ? "timed out" : summarize(name, r.code, r.out), output: tail(r.out), ms: r.ms });
  }
  return out;
}

export const checksPass = (cs: Check[]) => cs.length > 0 && cs.every((c) => c.ok !== false);
