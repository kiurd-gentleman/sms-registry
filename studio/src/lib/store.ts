import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DATA_DIR } from "./config";

// Builds are small JSON files in studio/.data (gitignored): no database, nothing to set up.

export const PHASES = ["plan", "code", "test", "docs", "review"] as const;
export type Phase = (typeof PHASES)[number];
export type Status =
  | "planning" | "awaiting_plan" | "coding" | "testing" | "documenting" | "review"
  | "merged" | "discarded" | "failed" | "stopped";
export type Agent = "you" | "studio" | "planner" | "coder" | "tester" | "docs";

export type Check = { name: string; ok: boolean | null; summary: string; output?: string; ms?: number };
export type Build = {
  id: string; slug: string; title: string; description: string; areas: string[]; doneWhen: string[];
  allowMigration: boolean; includeUi: boolean;
  branch: string; worktree: string; baseSha?: string;
  status: Status; phase: Phase;
  plan?: string; planNote?: string; summary?: string;
  pendingMessages: string[];
  checks: Check[]; fixAttempts: number; costUsd: number;
  error?: string; mergedSha?: string;
  createdAt: string; updatedAt: string; startedAt?: string; finishedAt?: string;
  /** Agent working time already used (ms). Time waiting for you (plan approval, review, stopped) is not counted. */
  workMs?: number;
  /** When the current agent run began; cleared when it ends. */
  runStartedAt?: string;
};

/** Minutes of agent working time, for the time limit (D-095). `running` = a run is live in this process. */
export function workMinutes(b: Pick<Build, "workMs" | "runStartedAt">, running: boolean, now = Date.now()) {
  const live = running && b.runStartedAt ? Math.max(0, now - Date.parse(b.runStartedAt)) : 0;
  return ((b.workMs ?? 0) + live) / 60_000;
}
export type BuildEvent = { t: string; agent: Agent; kind: "info" | "edit" | "command" | "say" | "error" | "gate"; text: string; code?: string; meta?: string };

const buildsDir = () => path.join(DATA_DIR, "builds");
const file = (id: string) => path.join(buildsDir(), `${id}.json`);
const eventsFile = (id: string) => path.join(buildsDir(), `${id}.events.jsonl`);

function ensure() {
  fs.mkdirSync(buildsDir(), { recursive: true });
}

/** Atomic write: a crash mid-write never leaves half a JSON file. */
function writeJson(p: string, v: unknown) {
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v, null, 2));
  fs.renameSync(tmp, p);
}

export function slugify(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "build";
}

export function createBuild(input: Pick<Build, "title" | "description" | "areas" | "doneWhen" | "allowMigration" | "includeUi">, paths: { branch: string; worktree: string; slug: string }): Build {
  ensure();
  const now = new Date().toISOString();
  const b: Build = {
    id: randomUUID(), ...input, ...paths, status: "planning", phase: "plan", pendingMessages: [], checks: [], fixAttempts: 0, costUsd: 0,
    createdAt: now, updatedAt: now,
  };
  writeJson(file(b.id), b);
  return b;
}

export function getBuild(id: string): Build | null {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  try {
    return JSON.parse(fs.readFileSync(file(id), "utf8")) as Build;
  } catch {
    return null;
  }
}

export function saveBuild(b: Build, patch: Partial<Build> = {}): Build {
  const next = { ...b, ...patch, updatedAt: new Date().toISOString() };
  writeJson(file(b.id), next);
  return next;
}

export function updateBuild(id: string, patch: Partial<Build> | ((b: Build) => Partial<Build>)): Build {
  const b = getBuild(id);
  if (!b) throw new Error("Build not found");
  return saveBuild(b, typeof patch === "function" ? patch(b) : patch);
}

export function listBuilds(): Build[] {
  ensure();
  return fs.readdirSync(buildsDir())
    .filter((f) => f.endsWith(".json"))
    .map((f) => getBuild(f.slice(0, -5)))
    .filter((b): b is Build => !!b)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addEvent(id: string, e: Omit<BuildEvent, "t">) {
  ensure();
  const ev: BuildEvent = { t: new Date().toISOString(), ...e, text: e.text.slice(0, 2000), code: e.code?.slice(0, 4000) };
  fs.appendFileSync(eventsFile(id), JSON.stringify(ev) + "\n");
}

export function getEvents(id: string): BuildEvent[] {
  try {
    return fs.readFileSync(eventsFile(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as BuildEvent);
  } catch {
    return [];
  }
}

export const isActive = (s: Status) => ["planning", "coding", "testing", "documenting"].includes(s);
export const isOpen = (s: Status) => !["merged", "discarded"].includes(s);
