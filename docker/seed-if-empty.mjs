// Container start-up step (D-137): load the demo data on the FIRST start only.
// `npm run db:seed` wipes everything, so running it on every restart would erase the user's work.
// SEED_DEMO_DATA="false" skips it; to reset on purpose: docker compose exec app npm run db:seed
import { spawnSync } from "node:child_process";
import pg from "pg";

if (process.env.SEED_DEMO_DATA === "false") {
  console.log("[seed] SEED_DEMO_DATA=false, skipping demo data.");
  process.exit(0);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query("SELECT count(*)::int AS n FROM staff_users");
await client.end();

if (rows[0].n > 0) {
  console.log("[seed] Database already has data, leaving it as it is.");
  process.exit(0);
}

console.log("[seed] Empty database: loading demo data...");
// shell on Windows: npx is npx.cmd there (lets the script also run outside the Linux container).
const r = spawnSync("npx", ["prisma", "db", "seed"], { stdio: "inherit", shell: process.platform === "win32" });
if (r.error) console.error("[seed] Could not start the seed:", r.error.message);
process.exit(r.status ?? 1);
