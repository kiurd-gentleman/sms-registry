import { redirect } from "next/navigation";

/** Old address (before D-051/D-052): kept so existing links still work. */
export default function StaffLogin() {
  redirect("/login");
}
