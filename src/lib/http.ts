import { AppError } from "./errors";

/** Parse a JSON body; a malformed body is a 400, not a 500. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "BAD_JSON", "Request body must be valid JSON.");
  }
}

/** Serialise Prisma Decimals and BigInts safely for JSON responses. */
export function ok(data: unknown, status = 200) {
  const body = JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}
