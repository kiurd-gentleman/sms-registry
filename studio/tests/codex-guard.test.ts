import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { guardrails } from "../src/lib/config";
import { checkChangedFiles } from "../src/lib/guard";
import { beginStep, endStep } from "../src/lib/codex-guard";

// Codex after-step guardrails (D-148): the same rules as decide(), applied to what a step changed, with undo.
const g = guardrails();
const ctx = { g, existingMigrations: ["20260101000000_init"] };

describe("checkChangedFiles (pure)", () => {
  test("coder: allowed folders pass; blocked, secret, applied-migration and outside paths fail", () => {
    const v = checkChangedFiles("coder", [
      { rel: "src/server/fees.ts", kind: "M" },
      { rel: "tests/new.test.ts", kind: "A" },
      { rel: ".env", kind: "M" },
      { rel: "studio/src/lib/guard.ts", kind: "M" },
      { rel: ".devstudio.json", kind: "M" },
      { rel: "prisma/migrations/20260101000000_init/migration.sql", kind: "M" },
      { rel: "package.json", kind: "M" },
    ], ctx);
    assert.deepEqual(v.map((x) => x.rel).sort(), [".devstudio.json", ".env", "package.json", "prisma/migrations/20260101000000_init/migration.sql", "studio/src/lib/guard.ts"]);
  });
  test("planner may change nothing; docs only .studio/docs and README", () => {
    assert.equal(checkChangedFiles("planner", [{ rel: "src/a.ts", kind: "M" }], ctx).length, 1);
    assert.equal(checkChangedFiles("docs", [{ rel: ".studio/docs/DECISIONS.md", kind: "M" }, { rel: "README.md", kind: "M" }], ctx).length, 0);
    assert.equal(checkChangedFiles("docs", [{ rel: "src/a.ts", kind: "M" }], ctx).length, 1);
  });
});

describe("beginStep / endStep on a real git folder", () => {
  test("keeps allowed changes and puts back exactly what the rules forbid, including .env", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-guard-test-"));
    const w = (rel: string, text: string) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
    const r = (rel: string) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), "utf8") : null);
    const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
    try {
      git("init", "-q");
      git("config", "user.email", "t@example.com");
      git("config", "user.name", "t");
      w(".gitignore", ".env\n");
      w("src/a.ts", "one");
      w("package.json", "{}");
      w(".env", "SECRET=1");
      git("add", "-A");
      git("commit", "-qm", "base");
      // An earlier step left an uncommitted (allowed) change: the undo must keep it, not reset to HEAD.
      w("package.json", '{"earlier":true}');

      const before = await beginStep(dir);
      w("src/a.ts", "two"); // allowed
      w("package.json", '{"codex":true}'); // not allowed
      w("notes.txt", "x"); // new file outside allowed folders
      w(".env", "SECRET=stolen"); // secret (git-ignored)
      const { violations } = await endStep(dir, before, "coder", ctx);

      assert.deepEqual(violations.map((v) => v.rel).sort(), [".env", "notes.txt", "package.json"]);
      assert.equal(r("src/a.ts"), "two", "allowed change kept");
      assert.equal(r("package.json"), '{"earlier":true}', "restored to before this step, not to HEAD");
      assert.equal(r("notes.txt"), null, "new disallowed file removed");
      assert.equal(r(".env"), "SECRET=1", ".env put back");
      assert.equal(git("rev-list", "--count", "HEAD").toString().trim(), "1", "no commits made");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
