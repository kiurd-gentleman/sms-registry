import { handle } from "@/lib/errors";
import { ok } from "@/lib/http";
import { logout } from "@/server/auth";

export const POST = handle(async () => {
  await logout();
  return ok({ signedOut: true });
});
