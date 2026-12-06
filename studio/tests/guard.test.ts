import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { guardrails } from "../src/lib/config";
import { canRun, decide, globToRegex, relInside } from "../src/lib/guard";

// Guardrails (D-089/D-090), checked against the real .devstudio.json.
const g = guardrails();
const wt = path.resolve("C:/wt/demo");
const ctx = { worktree: wt, g, existingMigrations: ["20260101000000_init"], testDb: false, allowMigration: true };
const ok = (d: { allow: boolean }) => assert.equal(d.allow, true, JSON.stringify(d));
const no = (d: { allow: boolean }) => assert.equal(d.allow, false, JSON.stringify(d));
const edit = (role: "coder" | "docs" | "planner", file: string, c = ctx) => decide(role, "Edit", { file_path: path.join(wt, file) }, c);

describe("globs", () => {
  test("** spans folders, * stays in one", () => {
    assert.ok(globToRegex("src/**").test("src/a/b/c.ts"));
    assert.ok(globToRegex("tests/*.ts").test("tests/a.ts"));
    assert.ok(!globToRegex("tests/*.ts").test("tests/x/a.ts"));
  });
  test("paths outside the build folder are refused", () => {
    assert.equal(relInside(wt, "../other/x.ts"), null);
    assert.equal(relInside(wt, "src/a.ts"), "src/a.ts");
  });
});

describe("what agents may edit", () => {
  test("the coder may edit source and tests", () => { ok(edit("coder", "src/server/fees.ts")); ok(edit("coder", "tests/fees.test.ts")); });
  test("the planner can't edit at all", () => no(edit("planner", "src/server/fees.ts")));
  test(".env is off limits, even to read; .env.example is fine", () => {
    no(decide("coder", "Read", { file_path: path.join(wt, ".env") }, ctx));
    no(edit("coder", ".env.local"));
    ok(edit("coder", ".env.example"));
  });
  test("an applied migration can't be changed, a new one can", () => {
    no(edit("coder", "prisma/migrations/20260101000000_init/migration.sql"));
    ok(edit("coder", "prisma/migrations/20270101000000_new/migration.sql"));
  });
  test("Studio itself, its config and git internals are blocked", () => {
    no(edit("coder", "studio/src/lib/guard.ts"));
    no(edit("coder", ".devstudio.json"));
    no(edit("coder", ".git/config"));
  });
  test("files outside the allow list are refused", () => no(edit("coder", "package.json")));
  test("the docs agent edits docs only", () => { ok(edit("docs", ".studio/docs/DECISIONS.md")); no(edit("docs", "src/app/page.tsx")); });
  test("writing outside the build folder is refused", () => no(decide("coder", "Write", { file_path: "C:/wt/other/x.ts" }, ctx)));
});

describe("what agents may run", () => {
  const run = (cmd: string, c = ctx) => canRun(cmd, g, c);
  test("checks are allowed", () => { ok(run("npm run typecheck")); ok(run("npm test")); ok(run("npx prisma generate")); });
  test("git writes are blocked; reads are allowed", () => { no(run("git push origin main")); no(run("git commit -m x")); ok(run("git status")); });
  test("chaining is refused", () => { no(run("npm test && git push")); no(run("npm test; rm -rf /")); no(run("echo $(cat .env)")); no(run("npm test | tee x")); });
  test("network tools and destructive commands are blocked", () => { no(run("curl https://example.com")); no(run("rm -rf src")); no(run("npx prisma migrate reset")); });
  test("migrations need a test DB and permission", () => {
    no(run("npx prisma migrate dev --name x"));
    ok(run("npx prisma migrate dev --name x", { ...ctx, testDb: true }));
    no(run("npx prisma migrate dev --name x", { ...ctx, testDb: true, allowMigration: false }));
  });
  test("unknown commands are refused", () => no(run("node -e 1")));
  test("the planner can't run commands", () => no(decide("planner", "Bash", { command: "npm test" }, ctx)));
});
