import { ZodError } from "zod";

/** An error we expect and can explain to the user. `code` is stable for API clients. */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, "NOT_FOUND", `${what} not found.`);
export const forbidden = (msg = "You don't have access to this.") => new AppError(403, "FORBIDDEN", msg);

export type ErrorBody = { error: { code: string; message: string; fields?: Record<string, string>; details?: unknown } };

/** Postgres SQLSTATE / constraint name, wherever the driver adapter put it on the error chain. */
function findDbInfo(e: unknown): { code?: string; constraint?: string; message?: string; target?: string[] } {
  const seen = new Set<unknown>();
  const out: { code?: string; constraint?: string; message?: string; target?: string[] } = {};
  const walk = (o: unknown, depth: number) => {
    if (!o || typeof o !== "object" || seen.has(o) || depth > 6) return;
    seen.add(o);
    const r = o as Record<string, unknown>;
    if (typeof r.originalCode === "string" && !out.code) out.code = r.originalCode;
    if (typeof r.constraint === "string" && !out.constraint) out.constraint = r.constraint;
    if (r.constraint && typeof r.constraint === "object") {
      const c = r.constraint as Record<string, unknown>;
      if (Array.isArray(c.fields)) out.target = c.fields as string[];
      if (typeof c.index === "string") out.constraint = c.index;
    }
    if (Array.isArray(r.target) && !out.target) out.target = r.target as string[];
    if (typeof r.originalMessage === "string" && !out.message) out.message = r.originalMessage;
    for (const k of ["cause", "meta", "driverAdapterError", "kind"]) walk(r[k], depth + 1);
  };
  walk(e, 0);
  return out;
}

const uniqueMessages: Record<string, string> = {
  email: "A student with this email already exists.",
  reference: "A payment with this reference has already been recorded.",
  reverses_payment_id: "This payment has already been reversed.",
  reversesPaymentId: "This payment has already been reversed.",
};

export function toErrorResponse(e: unknown): { status: number; body: ErrorBody } {
  if (e instanceof AppError) {
    return { status: e.status, body: { error: { code: e.code, message: e.message, fields: e.fields, details: e.details } } };
  }
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) {
      // A field left out entirely gets a plain "Required." instead of Zod's type jargon.
      const missing = issue.code === "invalid_type" && issue.message.includes("received undefined");
      fields[issue.path.join(".") || "_"] ??= missing ? "Required." : issue.message;
    }
    return { status: 400, body: { error: { code: "VALIDATION", message: "Please correct the highlighted fields.", fields } } };
  }
  const prismaCode = (e as { code?: unknown })?.code;
  const db = findDbInfo(e);
  if (prismaCode === "P2002" || db.code === "23505") {
    const key = (db.target ?? []).concat(db.constraint ?? "").find((k) => Object.keys(uniqueMessages).some((u) => k.includes(u)));
    const match = key ? Object.keys(uniqueMessages).find((u) => key.includes(u)) : undefined;
    return { status: 409, body: { error: { code: "DUPLICATE", message: match ? uniqueMessages[match] : "This record already exists." } } };
  }
  if (prismaCode === "P2025") return { status: 404, body: { error: { code: "NOT_FOUND", message: "Record not found." } } };
  if (prismaCode === "P2003" || db.code === "23503") {
    return { status: 409, body: { error: { code: "IN_USE", message: "This record is referenced by other records and can't be removed." } } };
  }
  if (db.code === "23514") {
    return { status: 400, body: { error: { code: "RULE_VIOLATION", message: `Rejected by database rule${db.constraint ? ` (${db.constraint})` : ""}.` } } };
  }
  if (db.code === "P0001") return { status: 409, body: { error: { code: "IMMUTABLE", message: "This record can't be changed; add a correcting entry instead." } } };
  if (db.code === "P0002") return { status: 400, body: { error: { code: "INVALID_TRANSITION", message: db.message ?? "Invalid status change." } } };
  console.error(e);
  return { status: 500, body: { error: { code: "INTERNAL", message: "Something went wrong. Please try again." } } };
}

/** Wrap a route handler so every thrown error becomes a consistent JSON error response. */
export function handle<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      const { status, body } = toErrorResponse(e);
      return Response.json(body, { status });
    }
  };
}
