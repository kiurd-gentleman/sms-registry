import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LateBadge, OverdueBadge, StatusBadge } from "@/components/badges";
import { formatDate, formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { registryDashboard } from "@/server/dashboard";

export default async function TodayPage(props: PageProps<"/staff">) {
  const sp = await props.searchParams;
  const d = await registryDashboard();
  const overduePage = paginate(d.overdue.students, pageParam(sp.page));
  const totalStudents = Object.values(d.counts).reduce((a, b) => a + b, 0);

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home" }]} />
        <h1 className="text-[1.75rem] font-bold tracking-tight text-ink">Today</h1>
        <p className="text-sm text-muted-foreground">What needs the Registry&apos;s attention, as of {formatDate(d.overdue.asOf)}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Overdue fees" value={formatMoney(d.overdue.total)} note={`${d.overdue.students.length} students`} href="#overdue" alert={d.overdue.students.length > 0} />
        <Stat title="Late work to grade" value={String(d.lateUngraded.length)} note="submitted after deadline" href="#late" alert={d.lateUngraded.length > 0} />
        <Stat title="Results ready to publish" value={String(d.readyToPublish.grades)} note={`${d.readyToPublish.students} students`} href="/staff/results" />
        <Stat title="Students" value={String(totalStudents)} note={`${d.counts.ENROLLED} enrolled · ${d.counts.DEFERRED} deferred · ${d.counts.WITHDRAWN} withdrawn · ${d.counts.COMPLETED} completed`} href="/staff/students" />
      </div>

      <Card id="overdue">
        <CardHeader>
          <CardTitle>Overdue balances</CardTitle>
          <CardDescription>An installment is overdue when payments don&apos;t cover it and its due date has passed. Payments clear the oldest installment first.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid grid-cols-3 gap-3">
            {d.overdue.buckets.map((b) => (
              <div key={b.bucket} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{b.bucket} overdue</p>
                <p className="text-lg font-semibold tabular-nums">{formatMoney(b.amount)}</p>
                <p className="text-xs text-muted-foreground">{b.students} {b.students === 1 ? "student" : "students"}</p>
              </div>
            ))}
          </div>
          {d.overdue.students.length === 0 ? (
            <p className="text-sm text-muted-foreground">No overdue balances.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow><TableHead>Student</TableHead><TableHead className="hidden md:table-cell">Programme</TableHead><TableHead className="hidden sm:table-cell">Status</TableHead><TableHead className="hidden sm:table-cell">Oldest unpaid due</TableHead><TableHead className="text-right">Overdue</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {overduePage.items.map((s) => (
                  <TableRow key={s.student_id}>
                    <TableCell><Link className="font-medium hover:underline" href={`/staff/students/${s.student_id}`}>{s.full_name}</Link><div className="text-xs text-muted-foreground">{s.student_number}<span className="md:hidden"> · {s.programme}</span></div><div className="mt-1 sm:hidden"><OverdueBadge days={s.worst} /></div></TableCell>
                    <TableCell className="hidden md:table-cell">{s.programme}</TableCell>
                    <TableCell className="hidden sm:table-cell"><StatusBadge status={s.status} /></TableCell>
                    <TableCell className="hidden sm:table-cell">{formatDate(s.oldest_due)} <OverdueBadge days={s.worst} /></TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(s.overdue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination info={overduePage.info} path="/staff" params={sp} hash="overdue" noun="students" />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="late">
          <CardHeader>
            <CardTitle>Late submissions awaiting a grade</CardTitle>
            <CardDescription>Accepted, but flagged so markers can apply the late policy.</CardDescription>
          </CardHeader>
          <CardContent>
            {d.lateUngraded.length === 0 ? <p className="text-sm text-muted-foreground">Nothing late waiting.</p> : (
              <ul className="grid gap-3">
                {d.lateUngraded.map((l) => (
                  <li key={l.submission_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span><Link href={`/staff/assessments/${l.assessment_id}`} className="font-medium hover:underline">{l.full_name}</Link> · {l.title}</span>
                    <LateBadge by={formatDuration(new Date(l.last_submitted_at).getTime() - new Date(l.deadline).getTime())} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Deadlines in the next 14 days</CardTitle>
          </CardHeader>
          <CardContent>
            {d.upcoming.length === 0 ? <p className="text-sm text-muted-foreground">No deadlines coming up.</p> : (
              <ul className="grid gap-3">
                {d.upcoming.map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 text-sm">
                    <span><Link href={`/staff/assessments/${a.id}`} className="font-medium hover:underline">{a.title}</Link> <span className="text-muted-foreground">({a.module.code})</span></span>
                    <span className="text-muted-foreground">{formatDateTime(a.deadline)} · {a._count.submissions} submitted</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ title, value, note, href, alert }: { title: string; value: string; note: string; href: string; alert?: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-xl border bg-card p-5 transition-colors hover:border-registry/40 hover:shadow-[0_8px_24px_-16px_rgba(15,27,45,0.35)] ${alert ? "border-[#f3d9bf]" : ""}`}
    >
      <p className="text-[13px] font-medium text-muted-foreground">{title}</p>
      <p className={`mt-1.5 text-[1.75rem] leading-tight font-bold tabular-nums ${alert ? "text-warn" : "text-ink"}`}>{value}</p>
      <p className={`mt-1 text-xs ${alert ? "text-warn" : "text-muted-foreground"}`}>{note}</p>
    </Link>
  );
}
