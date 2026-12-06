import fs from "node:fs";
import path from "node:path";
import { guardrails, worktreesDir } from "./config";
import { runAgent } from "./agent";
import { checksPass, runChecks } from "./checks";
import { changes, commitAll, createWorktree, removeWorktree, repoState, squashMerge } from "./git";
import { addEvent, createBuild, getBuild, isActive, listBuilds, saveBuild, slugify, updateBuild, workMinutes, type Build } from "./store";

// Moves a build through Plan → (you approve) → Code → Test (+ fix) → Docs → Review → (you merge).
// Runs inside the Studio server process; one AbortController per running build.

const g = globalThis as unknown as { __studioRuns?: Map<string, AbortController> };
const runs = (g.__studioRuns ??= new Map());

export const isRunning = (id: string) => runs.has(id);

/** A build whose status says "running" but which no process is running (Studio was restarted). */
export const isInterrupted = (b: Build) => isActive(b.status) && !runs.has(b.id);

/** After every await that can take a while: if the build was stopped, end quietly. */
function halt(signal: AbortSignal) {
  if (signal.aborted) throw new Error("Stopped.");
}

function spent(b: Build) {
  const l = guardrails().limits;
  // Only time agents spend working counts (D-095); waiting for your approval or review doesn't.
  const minutes = workMinutes(getBuild(b.id) ?? b, true);
  return { minutes, overTime: minutes > l.minutes, overCost: b.costUsd >= l.costUsd, budgetLeft: Math.max(0, l.costUsd - b.costUsd) };
}

function launch(id: string, work: (b: Build, signal: AbortSignal) => Promise<void>) {
  if (runs.has(id)) throw new Error("This build is already running.");
  const ac = new AbortController();
  runs.set(id, ac);
  const started = Date.now();
  const b = updateBuild(id, { runStartedAt: new Date(started).toISOString() });
  work(b, ac.signal)
    .catch((e) => {
      if (ac.signal.aborted) return;
      addEvent(id, { agent: "studio", kind: "error", text: "The build stopped with an error.", meta: e instanceof Error ? e.message : String(e) });
      updateBuild(id, { status: "failed", error: e instanceof Error ? e.message : String(e) });
    })
    .finally(() => {
      runs.delete(id);
      // Bank this run's working time; time until the next run (you deciding) is not counted.
      updateBuild(id, (cur) => ({ workMs: (cur.workMs ?? 0) + (Date.now() - started), runStartedAt: undefined }));
    });
}

export type NewBuild = { title: string; description: string; areas: string[]; doneWhen: string[]; allowMigration: boolean; includeUi: boolean };

export async function startBuild(input: NewBuild) {
  const gr = guardrails();
  const active = listBuilds().filter((b) => isRunning(b.id)).length;
  if (active >= gr.maxBuildsAtOnce) throw new Error(`${active} builds are already running (limit ${gr.maxBuildsAtOnce}). Wait for one to finish.`);
  const base = slugify(input.title);
  const taken = new Set(listBuilds().map((b) => b.slug));
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  const b = createBuild(input, { slug, branch: `studio/${slug}`, worktree: path.join(worktreesDir(), slug) });
  addEvent(b.id, { agent: "you", kind: "info", text: `Started the build: “${b.title}”` });
  launch(b.id, async (build, signal) => {
    addEvent(build.id, { agent: "studio", kind: "info", text: `Creating branch ${build.branch} and its own copy of the code` });
    const wt = await createWorktree(build.slug, build.worktree, build.branch);
    if (!wt.prismaOk) addEvent(build.id, { agent: "studio", kind: "error", text: "prisma generate failed in the build folder", code: wt.prismaOut.slice(-1500) });
    halt(signal);
    build = saveBuild(build, { baseSha: wt.baseSha, startedAt: new Date().toISOString() });
    await planPhase(build, signal);
  });
  return b;
}

async function planPhase(b: Build, signal: AbortSignal) {
  b = saveBuild(b, { status: "planning", phase: "plan", error: undefined });
  addEvent(b.id, { agent: "planner", kind: "info", text: "Reading the code and writing a plan" });
  const r = await runAgent(b, "planner", `Write a plan for this feature. Do not change any files.

FEATURE: ${b.title}
DESCRIPTION: ${b.description}
AREAS: ${b.areas.join(", ") || "not given"}
DONE WHEN (each becomes a test):
${b.doneWhen.map((d, i) => `${i + 1}. ${d}`).join("\n") || "- not given"}
DATABASE CHANGES ALLOWED: ${b.allowMigration ? "yes" : "no"}
SCREENS INCLUDED: ${b.includeUi ? "yes" : "no, server and API only"}

Read the relevant code first (src/server, src/app, prisma/schema.prisma, tests, and .studio/docs/DECISIONS.md for past rules).
Reply with ONLY the plan in this shape:
SUMMARY: one sentence.
STEPS:
1. <what> — <files>
(max 8 steps; include tests for every DONE WHEN line and a docs step: a new D-### in DECISIONS.md)
RISKS: short list (migrations, money logic, auth), or "none".`, { signal, budgetUsd: spent(b).budgetLeft });
  halt(signal);
  b = saveBuild(getBuild(b.id)!, { costUsd: getBuild(b.id)!.costUsd + r.costUsd });
  if (!r.ok) throw new Error(`Planner: ${r.error}`);
  b = saveBuild(b, { plan: r.text, status: "awaiting_plan" });
  addEvent(b.id, { agent: "planner", kind: "gate", text: "Plan ready. Waiting for your OK before any code is written." });
}

export function approvePlan(id: string, note?: string) {
  const b = getBuild(id);
  if (!b || b.status !== "awaiting_plan") throw new Error("This build isn't waiting for a plan approval.");
  saveBuild(b, { planNote: note?.trim() || undefined });
  addEvent(id, { agent: "you", kind: "gate", text: "Approved the plan", meta: note?.trim() ? `note: “${note.trim()}”` : undefined });
  launch(id, async (build, signal) => { await codePhase(build, signal); });
}

export function replan(id: string, feedback: string) {
  const b = getBuild(id);
  if (!b || b.status !== "awaiting_plan") throw new Error("This build isn't waiting for a plan approval.");
  saveBuild(b, { description: `${b.description}\n\nFeedback on the first plan: ${feedback.trim()}` });
  addEvent(id, { agent: "you", kind: "info", text: "Asked for a different plan", meta: feedback.trim() });
  launch(id, async (build, signal) => { await planPhase(build, signal); });
}

async function codePhase(b: Build, signal: AbortSignal, change?: string) {
  if (spent(b).overTime || spent(b).overCost) return pauseForLimit(b);
  b = saveBuild(b, { status: "coding", phase: "code" });
  const msgs = b.pendingMessages;
  if (msgs.length) b = saveBuild(b, { pendingMessages: [] });
  const r = await runAgent(b, "coder", `${change ? `CHANGE REQUESTED BY THE DEVELOPER AFTER REVIEW:\n${change}\n\nThe earlier work is already in this folder; adjust it.\n\n` : ""}Implement this approved plan in this folder.

FEATURE: ${b.title}
DESCRIPTION: ${b.description}
PLAN:
${b.plan}
${b.planNote ? `DEVELOPER'S NOTE ON THE PLAN: ${b.planNote}` : ""}
${msgs.length ? `MESSAGES FROM THE DEVELOPER:\n${msgs.map((m) => `- ${m}`).join("\n")}` : ""}
DONE WHEN (write a test for each, in tests/*.test.ts, node:test + assert/strict like the existing tests):
${b.doneWhen.map((d, i) => `${i + 1}. ${d}`).join("\n") || "- see plan"}

Do the code and the tests now. Do not update .studio/docs (a docs agent does that). Run \`npm run typecheck\` and \`npm run lint\` before you finish.
Finish with a short summary for the reviewer in plain words: what changed, and anything they should check by hand.`, { signal, budgetUsd: spent(b).budgetLeft });
  halt(signal);
  b = saveBuild(getBuild(b.id)!, { costUsd: getBuild(b.id)!.costUsd + r.costUsd, summary: r.text || getBuild(b.id)!.summary });
  if (!r.ok) throw new Error(`Coder: ${r.error}`);
  await commitAll(b.worktree, `${b.title}: code${change ? " (changes after review)" : ""}`);
  await testPhase(b, signal);
}

async function testPhase(b: Build, signal: AbortSignal) {
  b = saveBuild(b, { status: "testing", phase: "test" });
  addEvent(b.id, { agent: "tester", kind: "info", text: "Running typecheck, lint, tests and build" });
  const checks = await runChecks(b.worktree, signal, (name) => addEvent(b.id, { agent: "tester", kind: "command", text: `Running ${name.toLowerCase()}` }));
  halt(signal);
  b = saveBuild(getBuild(b.id)!, { checks });
  const failed = checks.filter((c) => c.ok === false);
  addEvent(b.id, { agent: "tester", kind: failed.length ? "error" : "info", text: checks.map((c) => `${c.ok === false ? "✖" : c.ok ? "✔" : "–"} ${c.name}: ${c.summary}`).join(" · ") });
  if (!failed.length) return docsPhase(b, signal);

  const limit = guardrails().limits.fixAttempts;
  if (b.fixAttempts >= limit || spent(b).overTime || spent(b).overCost) {
    addEvent(b.id, { agent: "studio", kind: "gate", text: `Checks still failing after ${b.fixAttempts} fix attempt(s). Review it, ask for changes, or discard.` });
    saveBuild(b, { status: "review", phase: "review" });
    return;
  }
  b = saveBuild(b, { fixAttempts: b.fixAttempts + 1 });
  const r = await runAgent(b, "tester", `These checks fail in this folder. Find the cause and fix the code (or a wrong test). Don't weaken a test just to make it pass.

${failed.map((c) => `### ${c.name}: ${c.summary}\n${c.output ?? ""}`).join("\n\n")}

When fixed, re-run the failing command once. Finish with one sentence on the cause.`, { signal, budgetUsd: spent(b).budgetLeft });
  b = saveBuild(getBuild(b.id)!, { costUsd: getBuild(b.id)!.costUsd + r.costUsd });
  halt(signal);
  if (r.text) addEvent(b.id, { agent: "tester", kind: "say", text: r.text.slice(0, 600) });
  await commitAll(b.worktree, `${b.title}: fix (attempt ${b.fixAttempts})`);
  return testPhase(b, signal);
}

async function docsPhase(b: Build, signal: AbortSignal) {
  b = saveBuild(b, { status: "documenting", phase: "docs" });
  const files = await changes(b.worktree, b.baseSha!);
  const r = await runAgent(b, "docs", `Update the project docs in .studio/docs/ for this finished change. Keep them terse (tables, bullets).

FEATURE: ${b.title}
WHAT THE CODER SAID: ${b.summary ?? ""}
FILES CHANGED: ${files.map((f) => f.path).join(", ")}

Do: append one new decision to .studio/docs/DECISIONS.md with the next free D-### id (one line + why, same table format);
update .studio/docs/PROGRESS.md (overwrite the relevant line, don't append history);
update the matching feature doc if one exists (e.g. FEES.md, AUTH.md, SCHEMA.md, DATA_FLOW.md, UI.md).
Finish with the list of docs you changed.`, { signal, budgetUsd: spent(b).budgetLeft });
  b = saveBuild(getBuild(b.id)!, { costUsd: getBuild(b.id)!.costUsd + r.costUsd });
  halt(signal);
  if (!r.ok) addEvent(b.id, { agent: "docs", kind: "error", text: "The docs agent didn't finish; you can still review the code.", meta: r.error });
  await commitAll(b.worktree, `${b.title}: docs`);
  saveBuild(b, { status: "review", phase: "review", finishedAt: new Date().toISOString() });
  addEvent(b.id, { agent: "studio", kind: "gate", text: "Ready for your review." });
}

function pauseForLimit(b: Build) {
  const s = spent(b);
  addEvent(b.id, { agent: "studio", kind: "gate", text: `Paused: ${s.overCost ? "cost" : "time"} limit for this build reached. Raise it in .devstudio.json and press Continue, or review / discard.` });
  saveBuild(b, { status: "stopped", error: "Limit reached" });
}

export function requestChanges(id: string, text: string) {
  const b = getBuild(id);
  if (!b || !["review", "stopped", "failed"].includes(b.status)) throw new Error("Changes can be asked for once the build is in review.");
  addEvent(id, { agent: "you", kind: "info", text: "Asked for changes", meta: text.trim() });
  // A change request gets a fresh time allowance, as before.
  saveBuild(b, { fixAttempts: 0, workMs: 0 });
  launch(id, async (build, signal) => { await codePhase(build, signal, text.trim()); });
}

/** Re-run the checks of a build in review, with no agent and no extra fix attempt (D-097). Pass → Docs → Review. */
export function recheck(id: string) {
  const b = getBuild(id);
  if (!b || b.status !== "review") throw new Error("Checks can be re-run once the build is in review.");
  if (runs.has(id)) throw new Error("Already running.");
  addEvent(id, { agent: "you", kind: "info", text: "Re-ran the checks" });
  // fixAttempts at the limit: a failure goes straight back to review instead of starting the tester agent.
  saveBuild(b, { fixAttempts: Math.max(b.fixAttempts, guardrails().limits.fixAttempts) });
  launch(id, async (build, signal) => { await testPhase(build, signal); });
}

/** Messages typed while agents work are handed to the next agent that starts. */
export function addMessage(id: string, text: string) {
  const b = getBuild(id);
  if (!b) throw new Error("Build not found");
  saveBuild(b, { pendingMessages: [...b.pendingMessages, text.trim()] });
  addEvent(id, { agent: "you", kind: "info", text: "Message for the agents", meta: text.trim() });
}

/** Continue an interrupted or stopped build from the phase it was in. */
export function resume(id: string) {
  const b = getBuild(id);
  if (!b) throw new Error("Build not found");
  if (runs.has(id)) throw new Error("Already running.");
  addEvent(id, { agent: "you", kind: "info", text: `Continued from ${b.phase}` });
  launch(id, async (build, signal) => {
    if (!build.baseSha) throw new Error("This build never got its own folder; discard it and start again.");
    if (build.phase === "plan") return planPhase(build, signal);
    if (build.phase === "code") return codePhase(build, signal);
    if (build.phase === "test") return testPhase(build, signal);
    if (build.phase === "docs") return docsPhase(build, signal);
  });
}

export function stop(id: string) {
  const ac = runs.get(id);
  if (!ac) throw new Error("This build isn't running.");
  ac.abort();
  runs.delete(id);
  updateBuild(id, { status: "stopped", error: "Stopped by you" });
  addEvent(id, { agent: "you", kind: "info", text: "Stopped the build" });
}

export async function merge(id: string, confirmed: boolean) {
  const b = getBuild(id);
  if (!b || b.status !== "review") throw new Error("Only a build in review can be merged.");
  if (!confirmed) throw new Error("Tick “I have read the changes” first.");
  if (!checksPass(b.checks)) throw new Error("Checks are failing. Ask for changes first.");
  const r = await squashMerge(b.worktree, b.branch, b.title);
  addEvent(id, { agent: "you", kind: "gate", text: `Merged into ${guardrails().baseBranch} as ${r.sha}`, meta: [r.docs.length ? `docs merged: ${r.docs.join(", ")}` : "", r.docsKept.length ? `kept main's version (conflict): ${r.docsKept.join("; ")}` : "", r.remap.length ? `decisions renumbered: ${r.remap.map(([a, b]) => `${a}→${b}`).join(", ")}` : ""].filter(Boolean).join(" · ") || undefined });
  await removeWorktree(b.worktree, b.branch);
  return saveBuild(b, { status: "merged", mergedSha: r.sha });
}

export async function discard(id: string) {
  const b = getBuild(id);
  if (!b) throw new Error("Build not found");
  runs.get(id)?.abort();
  runs.delete(id);
  if (b.baseSha || fs.existsSync(b.worktree)) await removeWorktree(b.worktree, b.branch);
  addEvent(id, { agent: "you", kind: "info", text: "Discarded the build. Its branch and folder were removed." });
  return saveBuild(b, { status: "discarded" });
}

export { repoState };
