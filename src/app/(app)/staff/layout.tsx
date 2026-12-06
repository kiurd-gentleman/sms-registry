import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { StaffShell } from "@/components/panel-shell";
import type { NavItem } from "@/components/app-nav";

const nav: NavItem[] = [
  { href: "/staff", label: "Today", icon: "today" },
  { href: "/staff/students", label: "Students", icon: "students" },
  { href: "/staff/fees", label: "Fees", icon: "fees" },
  { href: "/staff/programmes", label: "Programmes", icon: "programmes" },
  { href: "/staff/assessments", label: "Assessments", icon: "assessments" },
  { href: "/staff/results", label: "Results", icon: "results" },
];

/** Staff panel. Not signed in → /login; a signed-in student is sent back to their own portal. The API checks again. */
export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "staff") redirect("/student");
  return (
    <StaffShell nav={nav} user={{ name: s.staff.name, detail: s.staff.email }}>
      {children}
    </StaffShell>
  );
}
