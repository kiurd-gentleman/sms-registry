// Start-up for the "app" container (D-138). Runs every step a new developer would do by hand, then starts
// the SMS Registry in dev mode. Each step is skipped when it's already done, so restarts are quick and never wipe data.
// Written in Node (not sh) so Windows line endings in a Windows checkout can't break it.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";

const log = (m) => console.log(`[setup] ${m}`);
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`[setup] FAILED: ${cmd} ${args.join(" ")}`);
    process.exit(r.status ?? 1);
  }
}

// 1. .env: created from .env.example on first run, with a fresh random SESSION_SECRET. The containers get their
//    settings from docker-compose.yml; this file is for running the app by hand later (README Option B).
if (!fs.existsSync(".env")) {
  const secret = randomBytes(32).toString("base64url");
  const text = fs.readFileSync(".env.example", "utf8").replace(/^SESSION_SECRET=[^\r\n]*/m, `SESSION_SECRET="${secret}"`);
  fs.writeFileSync(".env", text);
  log("Created .env from .env.example (random SESSION_SECRET).");
}

// 2. Packages: npm ci only when package-lock.json changed since the last install (node_modules is a Docker volume,
//    so these are Linux builds and never mix with a Windows/macOS node_modules on the host).
const lockHash = createHash("sha256").update(fs.readFileSync("package-lock.json")).digest("hex");
const marker = "node_modules/.docker-lock-hash";
// The AI programs are large "optional" downloads; if one times out, npm skips it WITHOUT failing (D-144).
// Check they are really there; retry once; otherwise warn and don't mark the install done, so the next start retries.
const arch = process.arch === "arm64" ? "arm64" : "x64";
const nativePrograms = [`node_modules/@anthropic-ai/claude-agent-sdk-linux-${arch}`, `node_modules/@openai/codex-linux-${arch}`];
const missingPrograms = () => nativePrograms.filter((p) => !fs.existsSync(p));
if (!fs.existsSync(marker) || fs.readFileSync(marker, "utf8") !== lockHash) {
  log("Installing packages (npm ci)...");
  run("npm", ["ci", "--no-audit", "--no-fund"]); // postinstall also runs `prisma generate`
  if (missingPrograms().length) {
    log(`Retrying: these didn't install (download timeout?): ${missingPrograms().join(", ")}`);
    run("npm", ["ci", "--no-audit", "--no-fund"]);
  }
  if (missingPrograms().length) {
    log(`WARNING: still missing ${missingPrograms().join(", ")}. The AI assistant can't use that connection; restart the app container to retry.`);
  } else {
    fs.writeFileSync(marker, lockHash);
  }
} else {
  log("Packages up to date.");
  run("npx", ["prisma", "generate"]); // cheap; keeps the client in step with schema.prisma
}

// 3. Extra databases: shadow DB (for `prisma migrate dev`) and Dev Studio's throwaway test DB.
const { default: pg } = await import("pg");
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
for (const name of ["sms_shadow", "sms_studio_test"]) {
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
  if (!rowCount) {
    await admin.query(`CREATE DATABASE ${name}`);
    log(`Created database ${name}.`);
  }
}
await admin.end();

// 4. Tables, constraints, triggers: every migration not yet applied.
run("npx", ["prisma", "migrate", "deploy"]);

// 5. Demo data, first start only.
run("node", ["docker/seed-if-empty.mjs"]);

// 6. Start the app; pass Docker's stop signal through so `docker compose down` is quick.
log("Starting SMS Registry on http://localhost:3000 ...");
const app = spawn("npx", ["next", "dev", "-H", "0.0.0.0", "-p", "3000"], { stdio: "inherit" });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => app.kill(sig));
app.on("exit", (code) => process.exit(code ?? 0));
