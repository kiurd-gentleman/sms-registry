import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import Link from "next/link";
import { Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LateBadge, OverdueBadge, StatusBadge } from "@/components/badges";
import { requireStudent } from "@/lib/session";
import { formatDate, formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { getStudentAccount } from "@/server/fees";
import { listAssessmentsForStudent, submissionWindow } from "@/server/assessments";

export default async function StudentHome(props: PageProps<"/student">) {
  const me = await requireStudent();
  const sp = await props.searchParams;
  const [account, { student, assessments }] = await Promise.all([getStudentAccount(me.id), listAssessmentsForStudent(me.id)]);
  const assessmentsPage = paginate(assessments, pageParam(sp.page)); // D-073
  const t = account.totals;
  const next = account.schedule.flatMap((a) => a.installments).find((i) => !i.cancelledAt && i.unpaid.gt(0));
  // The nearest deadline the student can still act on drives the saffron banner (D-055).
  const urgent = student.status === "ENROLLED"
    ? assessments
        .filter((a) => submissionWindow(a, Boolean(a.submission)).kind === "open" && !a.submission)
        .sort((a, b) => a.deadline.getTime() - b.deadline.getTime())[0]
    : undefined;
  const paidShare = t.due.gt(0) ? Math.min(100, Math.max(0, Math.round(t.paid.div(t.due).mul(100).toNumber()))) : 100;

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home" }]} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight text-primary">Hello, {student.fullName.split(" ")[0]}</h1>
          <StatusBadge status={student.status} />
        </div>
        <p className="mt-1 text-[15px] text-muted-foreground tabular-nums">{student.studentNumber}</p>
      </div>

      {urgent && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-saffron px-6 py-5 text-[#1b1840]">
          <div className="flex items-center gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-portal text-saffron" aria-hidden><Upload className="size-5" /></span>
            <div>
              <p className="font-extrabold">{urgent.title} closes {formatDateTime(urgent.deadline)}</p>
              <p className="text-sm text-[#4a3a10]">{urgent.module.code}: {urgent.module.title}. You haven&apos;t uploaded anything yet.</p>
            </div>
          </div>
          <Link href={`/student/assessments/${urgent.id}`} className="inline-flex h-11 items-center rounded-full bg-portal px-5 text-sm font-bold text-white transition-colors hover:bg-portal-deep">Upload work</Link>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>My fees</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-6">
          <FeeRing share={paidShare} />
          <div className="grid min-w-0 flex-1 gap-2">
          <p className="text-3xl font-extrabold tabular-nums">
            {t.balance.isNegative() ? <span className="text-emerald-700 dark:text-emerald-400">{formatMoney(t.balance.abs())} in credit</span> : formatMoney(t.balance)}
            {!t.balance.isNegative() && <span className="ml-2 text-base font-normal text-muted-foreground">outstanding</span>}
          </p>
          {t.overdue.gt(0) ? (
            <p className="text-sm text-destructive">{formatMoney(t.overdue)} is overdue. Please pay or contact the Registry. <OverdueBadge days={t.worstDays} /></p>
          ) : next ? (
            <p className="text-sm text-muted-foreground">Next installment: {formatMoney(next.unpaid)} due {formatDate(next.dueDate)}.</p>
          ) : <p className="text-sm text-muted-foreground">Nothing is due.</p>}
          <p className="text-sm text-muted-foreground tabular-nums">{formatMoney(t.paid)} paid of {formatMoney(t.due)} charged.</p>
          </div>
        </CardContent>
      </Card>

      <Card id="assessments" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>My assessments</CardTitle>
          <CardDescription>You can replace your upload as often as you like before the deadline. After the deadline, work is still accepted until the cut-off but marked late.</CardDescription>
        </CardHeader>
        <CardContent>
          {assessments.length === 0 ? <p className="text-sm text-muted-foreground">No assessments yet.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Assessment</TableHead><TableHead className="hidden sm:table-cell">Deadline</TableHead><TableHead>My submission</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {assessmentsPage.items.map((a) => {
                  const latest = a.submission?.versions[0];
                  const w = submissionWindow(a, Boolean(a.submission));
                  const canSubmit = student.status === "ENROLLED" && (w.kind === "open" || w.kind === "late-allowed");
                  return (
                    <TableRow key={a.id}>
                      <TableCell><span className="font-medium">{a.title}</span><div className="text-xs text-muted-foreground">{a.module.code}: {a.module.title}</div><div className="text-xs text-muted-foreground sm:hidden">Due {formatDateTime(a.deadline)}</div></TableCell>
                      <TableCell className="hidden sm:table-cell text-sm">{formatDateTime(a.deadline)}</TableCell>
                      <TableCell className="text-sm">
                        {latest ? (
                          <div className="grid gap-1">
                            <span>{latest.originalFilename} <span className="text-muted-foreground">(v{latest.versionNumber})</span></span>
                            {latest.submittedAt > a.deadline ? <LateBadge by={formatDuration(latest.submittedAt.getTime() - a.deadline.getTime())} /> : <Badge className="w-fit bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">On time</Badge>}
                          </div>
                        ) : <span className="text-muted-foreground">Not submitted</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        {canSubmit ? <Link href={`/student/assessments/${a.id}`} className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-portal-deep">{latest ? "Resubmit" : w.kind === "late-allowed" ? "Submit late" : "Submit"}</Link>
                          : <span className="text-xs text-muted-foreground">{w.kind === "closed" ? "Closed" : w.kind === "late-blocked" ? "Deadline passed" : "Not enrolled"}</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <Pagination info={assessmentsPage.info} path="/student" params={sp} hash="assessments" noun="assessments" />
        </CardContent>
      </Card>
    </div>
  );
}

/** Share of charged fees paid so far, as a ring. */
function FeeRing({ share }: { share: number }) {
  const c = 2 * Math.PI * 42;
  return (
    <svg viewBox="0 0 100 100" className="size-28 shrink-0" role="img" aria-label={`${share}% of fees paid`}>
      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--muted)" strokeWidth="11" />
      {share > 0 && <circle cx="50" cy="50" r="42" fill="none" stroke="var(--portal)" strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${(share / 100) * c} ${c}`} transform="rotate(-90 50 50)" />}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" fontSize="19" fontWeight="800" fill="currentColor">{share}%</text>
    </svg>
  );
}
