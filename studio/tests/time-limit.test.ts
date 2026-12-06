import { test } from "node:test";
import assert from "node:assert/strict";
import { workMinutes } from "../src/lib/store";

// D-095: the build time limit counts agent working time, not time spent waiting for the developer.
test("waiting for approval doesn't count; only finished and live runs do", () => {
  const now = Date.parse("2026-12-06T22:00:00Z");
  assert.equal(workMinutes({}, false, now), 0);
  assert.equal(workMinutes({ workMs: 5 * 60_000 }, false, now), 5); // plan took 5 min, then 2 h waiting: still 5
  const live = { workMs: 5 * 60_000, runStartedAt: "2026-12-06T21:50:00Z" };
  assert.equal(workMinutes(live, true, now), 15); // + current 10-min run
  assert.equal(workMinutes(live, false, now), 5); // stale run marker after a Studio restart isn't counted
});

// D-097: commands in a build folder must not inherit Studio's own `next dev` environment.
test("build commands get no NODE_ENV, Next internals or API keys", async () => {
  const { cleanEnv } = await import("../src/lib/proc");
  const saved = { ...process.env };
  Object.assign(process.env, { NODE_ENV: "development", __NEXT_PRIVATE_X: "1", NEXT_RUNTIME: "nodejs", ANTHROPIC_API_KEY: "sk-test", NEXT_PUBLIC_KEEP: "yes" });
  try {
    const env = cleanEnv();
    for (const k of ["NODE_ENV", "__NEXT_PRIVATE_X", "NEXT_RUNTIME", "ANTHROPIC_API_KEY"]) assert.equal(env[k], undefined, k);
    assert.equal(env.NEXT_PUBLIC_KEEP, "yes");
    assert.ok(env.PATH || env.Path, "PATH is kept");
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test("Turbopack root for a build folder holds both the folder and the main checkout", async () => {
  const { commonRoot } = await import("../src/lib/proc");
  const path = await import("node:path");
  const repo = path.resolve("/work/test/student-management-system");
  assert.equal(commonRoot(path.resolve("/work/test/sms-wt/my-build"), repo), path.resolve("/work/test"));
  assert.equal(commonRoot(repo, repo), repo);
});
