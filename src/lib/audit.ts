import type { Tx } from "./db";

type AuditEntry = {
  actorType: "STAFF" | "STUDENT" | "SYSTEM";
  actorId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
};

/** Append one audit row inside the caller's transaction, so the change and its record commit together. */
export async function audit(tx: Tx, e: AuditEntry) {
  const json = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  await tx.auditLog.create({
    data: {
      actorType: e.actorType,
      actorId: e.actorId ?? null,
      entityType: e.entityType,
      entityId: e.entityId,
      action: e.action,
      reason: e.reason ?? null,
      before: json(e.before),
      after: json(e.after),
    },
  });
}
