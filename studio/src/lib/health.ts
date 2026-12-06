import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, REPO_DIR } from "./config";
import { existingMigrations } from "./git";
import { run } from "./proc";
import type { Check } from "./store";

// "Repo health" strip: checks on the main checkout, run when you press the button (results cached).
// No `next build` here: it would fight a running `next dev` over the .next folder.

const file = () => path.join(DATA_DIR, "health.json");
export type Health = { at: string; checks: Check[] } | null;

export function readHealth(): Health {
  try { return JSON.parse(fs.readFileSync(file(), "utf8")); } catch { return null; }
}

export async function runHealth() {
  const steps: [string, string[]][] = [["Typecheck", ["run", "typecheck"]], ["Lint", ["run", "lint"]], ["Tests", ["test"]]];
  const checks: Check[] = [];
  for (const [name, args] of steps) {
    const r = await run("npm", args, { cwd: REPO_DIR, shell: true, timeoutMs: 10 * 60_000 });
    const pass = r.out.match(/ℹ pass (\d+)/), total = r.out.match(/ℹ tests (\d+)/);
    checks.push({ name, ok: r.code === 0, summary: name === "Tests" && pass && total ? `${pass[1]} / ${total[1]}` : r.code === 0 ? "Clean" : "Failing", ms: r.ms, output: r.out.slice(-3000) });
  }
  const h = { at: new Date().toISOString(), checks };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(h, null, 2));
  return h;
}

export function latestDecision() {
  try {
    const md = fs.readFileSync(path.resolve(REPO_DIR, "..", "docs", "DECISIONS.md"), "utf8");
    const ids = [...md.matchAll(/\| (D-\d{3}) \|/g)].map((m) => m[1]);
    return ids.at(-1) ?? "—";
  } catch { return "—"; }
}

export const migrationCount = () => existingMigrations(REPO_DIR).length;
