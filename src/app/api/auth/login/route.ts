import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { login, loginSchema } from "@/server/auth";

/** Sign in as staff or student. Sets the signed session cookie; 401 BAD_CREDENTIALS, 429 LOCKED. */
export const POST = handle(async (req: Request) => ok(await login(loginSchema.parse(await readJson(req)))));
