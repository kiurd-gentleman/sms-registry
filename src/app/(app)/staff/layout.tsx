import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { StaffShell } from "@/components/panel-shell";
import type { NavItem } from "@/components/app-nav";
import { pendingCount } from "@/server/ai/queries";

const baseNav: NavItem[] = [
  { href: "/staff", label: "Today", icon: "today" },
  { href: "/staff/students", label: "Students", icon: "students" },
  { href: "/staff/fees", label: "Fees", icon: "fees" },
  { href: "/staff/programmes", label: "Programmes", icon: "programmes" },
  { href: "/staff/assessments", label: "Assessments", icon: "assessments" },
  { href: "/staff/results", label: "Results", icon: "results" },
  { href: "/staff/reports", label: "Reports", icon: "reports" },
];

/** Staff panel. Not signed in → /login; a signed-in student is sent back to their own portal. The API checks again. */
export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "staff") redirect("/student");
  const waiting = await pendingCount();
  // D-088: the AI assistant (built as Agentic UI, D-087) is a menu with a submenu inside the staff panel.
  // D-118: its own "Assistant" section; Activity log and Agents left the menu (pages stay, linked from the AI home).
  const aiNav: NavItem[] = [
    {
      href: "/staff/ai", label: "AI assistant", icon: "ai", accent: true,
      children: [
        { href: "/staff/ai", label: "Ask" },
        { href: "/staff/ai/tasks", label: "My tasks" },
        { href: "/staff/ai/decisions", label: "Needs my decision", badge: waiting },
        { href: "/staff/ai/settings", label: "Settings" },
      ],
    },
  ];
  return (
    <StaffShell nav={baseNav} aiNav={aiNav} user={{ name: s.staff.name, detail: s.staff.email }} aiWaiting={waiting}>
      {children}
    </StaffShell>
  );
}
