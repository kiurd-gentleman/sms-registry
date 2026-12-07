import { handle } from "@/lib/errors";
import { readJson, ok } from "@/lib/http";
import { requireStaff } from "@/lib/session";
import { profileSchema, updateStaffProfile } from "@/server/profile";

/** Staff: update your own name and email (D-119). */
export const PATCH = handle(async (req: Request) => {
  const staff = await requireStaff();
  return ok(await updateStaffProfile(staff.id, profileSchema.parse(await readJson(req))));
});
