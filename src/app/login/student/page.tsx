import { redirect } from "next/navigation";

/** Old address (before D-051/D-052): kept so existing links still work, e.g. sign-in details handed to students earlier. */
export default function StudentLogin() {
  redirect("/login");
}
