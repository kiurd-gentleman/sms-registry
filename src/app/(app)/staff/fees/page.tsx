import { Breadcrumbs } from "@/components/breadcrumbs";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OverdueBadge, StatusBadge } from "@/components/badges";
import { todayISO } from "@/lib/config";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { feesOverview, overdueReport } from "@/server/fees";

/**
 * Fees = who owes what (D-053). Prices live on the Programmes page since D-062; this page only flags when they need attention.
 * Taking a payment happens on the student's own page.
 */
export default async function FeesPage(props: PageProps<"/staff/fees">) {
  const sp = await props.searchParams;
  const [{ years }, overdue] = await Promise.all([feesOverview(), overdueReport()]);
  const today = todayISO();
  const current = years.find((y) => y.year.startDate <= today) ?? years[0];
  const needsAction = current ? current.programmes.filter((p) => !p.price || p.missing > 0 || p.outdated > 0).length : 0;
  const totalOverdueStudents = overdue.students.length;
  const { items: behind, info } = paginate(overdue.students, pageParam(sp.page));

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Fees" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Fees</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Who is behind on payments. To take a payment, open the student and use <span className="font-medium text-foreground">Record a payment</span>. Programme prices are on the <Link href="/staff/programmes" className="font-medium text-primary hover:underline">Programmes</Link> page.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Overdue now" value={formatMoney(overdue.total)} note="across all students" tone={totalOverdueStudents ? "bad" : "good"} href="#overdue" />
        <Stat label="Students behind" value={String(totalOverdueStudents)} note={totalOverdueStudents ? "see the list below" : "nobody is late"} tone={totalOverdueStudents ? "bad" : "good"} href="#overdue" />
        <Stat label={`Prices for ${current?.year.label ?? "this year"}`} value={needsAction ? `${needsAction} to fix` : "All set"} note={needsAction ? `${needsAction === 1 ? "programme needs" : "programmes need"} a price or Apply: open Programmes →` : "open Programmes →"} tone={needsAction ? "warn" : "good"} href={current ? `/staff/programmes?year=${current.year.id}` : "/staff/programmes"} />
      </div>

      {/* ── 1. Who is late ── */}
      <Card id="overdue" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>Students behind on payments</CardTitle>
          <CardDescription>An installment counts as overdue the day after its due date if it isn&apos;t fully paid. As of {formatDate(overdue.asOf)}. Open a student to record a payment.</CardDescription>
        </CardHeader>
        <CardContent>
          {overdue.students.length === 0 ? <p className="text-sm text-muted-foreground">Nobody is behind. 🎉</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Student</TableHead><TableHead className="hidden md:table-cell">Status</TableHead><TableHead className="hidden sm:table-cell">Late since</TableHead><TableHead className="text-right"><span className="hidden sm:inline">Overdue amount</span><span className="sm:hidden">Overdue</span></TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {behind.map((s) => (
                  <TableRow key={s.student_id}>
                    <TableCell><span className="font-medium">{s.full_name}</span> <span className="text-xs text-muted-foreground"><span className="whitespace-nowrap">{s.student_number}</span> · {s.programme}</span><div className="mt-1 sm:hidden"><OverdueBadge days={s.worst} /></div></TableCell>
                    <TableCell className="hidden md:table-cell"><StatusBadge status={s.status} /></TableCell>
                    <TableCell className="hidden sm:table-cell">{formatDate(s.oldest_due)} <OverdueBadge days={s.worst} /></TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(s.overdue)}</TableCell>
                    <TableCell className="text-right"><Link href={`/staff/students/${s.student_id}#fees`} className="text-sm font-medium whitespace-nowrap text-primary hover:underline"><span className="hidden sm:inline">Open to take payment →</span><span className="sm:hidden">Pay</span></Link></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination info={info} path="/staff/fees" params={sp} hash="overdue" noun="students" />
        </CardContent>
      </Card>

    </div>
  );
}

function Stat({ label, value, note, tone, href }: { label: string; value: string; note: string; tone?: "good" | "bad" | "warn"; href: string }) {
  return (
    <a href={href} className="rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "bad" && "text-destructive", tone === "warn" && "text-amber-700 dark:text-amber-400", tone === "good" && "text-emerald-700 dark:text-emerald-400")}>{value}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </a>
  );
}
