// Start-up for the "studio" container (D-138): Dev Studio, the local development panel (D-089).
// It works on the mounted project folder (your real git repo): build branches, worktrees, merges into main.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";

const log = (m) => console.log(`[studio] ${m}`);
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`[studio] FAILED: ${cmd} ${args.join(" ")}`);
    process.exit(r.status ?? 1);
  }
}
const git = (...args) => run("git", ["config", "--global", ...args]);

// 1. git inside the container
git("--add", "safe.directory", "*"); // the mounted folder belongs to your host user, not the container's
git("core.autocrlf", "input"); // a Windows checkout (CRLF files) must not look like every file changed
if (process.env.GIT_USER_NAME && process.env.GIT_USER_EMAIL) {
  git("user.name", process.env.GIT_USER_NAME);
  git("user.email", process.env.GIT_USER_EMAIL);
} else {
  log("WARNING: GIT_USER_NAME / GIT_USER_EMAIL not set in .env, so Dev Studio can't commit builds. See README.");
}
if (!process.env.ANTHROPIC_API_KEY && !process.env.CLAUDE_CODE_OAUTH_TOKEN) {
  log("Note: no ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_TOKEN, so agents can't run until you add one (README).");
}

// 2. Dev Studio's own packages (its own volume), only when its lockfile changed.
const lockHash = createHash("sha256").update(fs.readFileSync("studio/package-lock.json")).digest("hex");
const marker = "studio/node_modules/.docker-lock-hash";
// The AI programs are large optional downloads npm skips silently on a timeout (D-145): check, retry once, else warn.
const arch = process.arch === "arm64" ? "arm64" : "x64";
const programs = [`studio/node_modules/@anthropic-ai/claude-agent-sdk-linux-${arch}`, `studio/node_modules/@openai/codex-linux-${arch}`];
const missing = () => programs.filter((p) => !fs.existsSync(p));
if (!fs.existsSync(marker) || fs.readFileSync(marker, "utf8") !== lockHash) {
  log("Installing Dev Studio packages...");
  run("npm", ["ci", "--no-audit", "--no-fund"], { cwd: "studio" });
  if (missing().length) {
    log(`Retrying: these didn't install: ${missing().join(", ")}`);
    run("npm", ["ci", "--no-audit", "--no-fund"], { cwd: "studio" });
  }
  if (missing().length) log(`WARNING: still missing ${missing().join(", ")}; that connection won't work. Restart the studio container to retry.`);
  else fs.writeFileSync(marker, lockHash);
}

// 3. Start. Inside the container it listens on all interfaces; docker-compose.yml publishes it on 127.0.0.1 only,
//    so it stays local-only as designed.
log("Starting Dev Studio on http://127.0.0.1:4100 ...");
const studio = spawn("npx", ["next", "dev", "-H", "0.0.0.0", "-p", "4100"], { stdio: "inherit", cwd: "studio" });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => studio.kill(sig));
studio.on("exit", (code) => process.exit(code ?? 0));
