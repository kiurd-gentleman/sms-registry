import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// One client per process. In dev, Next.js hot reload re-imports modules, so we park the
// instance on globalThis to avoid opening a new connection pool on every edit.
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  // `prisma dev` (PGlite) serves one connection at a time; extra pooled connections get dropped.
  // Set DB_POOL_MAX=1 for it. Real PostgreSQL keeps the driver default (10).
  const max = Number(process.env.DB_POOL_MAX) || undefined;
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, ...(max ? { max } : {}) }),
    // Password hashes never leave the database layer by accident: every query omits them unless it
    // selects the column explicitly (only the sign-in check does).
    omit: { student: { passwordHash: true }, staffUser: { passwordHash: true } },
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
