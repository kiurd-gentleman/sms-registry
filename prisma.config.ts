import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Read leniently (D-160): `npm install` runs `prisma generate`, which needs no database, so a fresh clone without
    // `.env` still installs. Commands that do need it (migrate, seed) stop with "Connection url is empty".
    url: process.env.DATABASE_URL ?? "",
    // Optional: only needed when the server can't create its own shadow DB (e.g. `prisma dev`).
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
