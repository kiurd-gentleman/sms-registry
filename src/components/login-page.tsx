import { redirect } from "next/navigation";
import { LoginForm, type DemoAccounts } from "@/components/login-form";
import { prisma } from "@/lib/db";
import { DEMO_NOTES, DEMO_PASSWORDS, demoMode } from "@/lib/demo";
import { getSession } from "@/lib/session";

const STATUS_TAG: Record<string, string | undefined> = { DEFERRED: "Deferred", WITHDRAWN: "Withdrawn", COMPLETED: "Completed" };

async function demoAccounts(): Promise<DemoAccounts | null> {
  if (!demoMode()) return null;
  try {
    const [staff, students] = await Promise.all([
      prisma.staffUser.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" }, select: { email: true, name: true } }),
      prisma.student.findMany({ orderBy: { studentNumber: "asc" }, select: { email: true, fullName: true, status: true } }),
    ]);
    const note = (email: string) => DEMO_NOTES[email] ?? "";
    return [
      { label: "Staff", password: DEMO_PASSWORDS.staff, accounts: staff.map((r) => ({ email: r.email, name: r.name, note: note(r.email) })) },
      { label: "Students", password: DEMO_PASSWORDS.student, accounts: students.map((r) => ({ email: r.email, name: r.fullName, note: note(r.email), tag: STATUS_TAG[r.status] })) },
    ];
  } catch {
    return null;
  }
}

/** One sign-in page and one form for staff and students (D-052). The server finds the role from the email. */
export async function LoginPage() {
  const s = await getSession().catch(() => null);
  if (s) redirect(s.role === "staff" ? "/staff" : "/student");
  return <LoginForm demo={await demoAccounts()} />;
}
