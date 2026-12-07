import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { StudentShell } from "@/components/panel-shell";

const nav = [
  { href: "/student", label: "Home" },
  { href: "/student/assessments", label: "Assessments" },
  { href: "/student/fees", label: "Fees" },
  { href: "/student/results", label: "Results" },
];

/** Student portal. Not signed in → /login; staff are sent back to the Registry panel. The API checks again. */
export default async function StudentLayout({ children }: LayoutProps<"/student">) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "student") redirect("/staff");
  return (
    <StudentShell nav={nav} user={{ name: s.student.fullName, detail: s.student.studentNumber }}>
      {children}
    </StudentShell>
  );
}
