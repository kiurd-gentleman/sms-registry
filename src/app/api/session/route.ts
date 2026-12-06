import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { requireSession } from "@/lib/session";

/** Who is signed in (401 if nobody). Signing in and out: /api/auth/login, /api/auth/logout. */
export const GET = handle(async () => ok(await requireSession()));
