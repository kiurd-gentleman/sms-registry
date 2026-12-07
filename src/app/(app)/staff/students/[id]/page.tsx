import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { pageInfo, pageParam, paginate } from "@/lib/pagination";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ClassBadge, LateBadge, OverdueBadge, ResultBadge, StatusBadge } from "@/components/badges";
import { prisma } from "@/lib/db";
import { appConfig, todayISO } from "@/lib/config";
import { formatDate, formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { getStudentAccount, hasOverdueFees } from "@/server/fees";
import { classify } from "@/server/results";
import { ALLOWED_TRANSITIONS, getStudent } from "@/server/students";
import { EditStudent } from "./edit-student";
import { FeeChange, RecordPayment, ReleaseControls, ReverseButton, StatusForm } from "./actions";

export default async function StudentPage(props: PageProps<"/staff/students/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const student = await getStudent(id);
  const [account, grades, prices, overdue, assessments] = await Promise.all([
    getStudentAccount(id),
    prisma.grade.findMany({ where: { studentId: id }, include: { assessment: { include: { module: true } } }, orderBy: { assessment: { deadline: "asc" } } }),
    prisma.programmeFee.findMany({ where: { programmeId: student.programmeId }, include: { academicYear: true }, orderBy: { academicYear: { startYear: "desc" } } }),
    hasOverdueFees(id),
    // Which assessments this student is on (D-059), same rule as the gradebook: their programme's assessments
    // while ENROLLED, plus any assessment they already handed in or were graded on (whatever their status now).
    prisma.assessment.findMany({
      where: {
        OR: [
          ...(student.status === "ENROLLED" ? [{ module: { programmeId: student.programmeId } }] : []),
          { submissions: { some: { studentId: id } } },
          { grades: { some: { studentId: id } } },
        ],
      },
      include: {
        module: true,
        submissions: { where: { studentId: id }, include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } } },
      },
      orderBy: { deadline: "asc" },
    }),
  ]);
  const gradeBy = new Map(grades.map((g) => [g.assessmentId, g]));
  // Each list on this page has its own page param so paging one never moves the others (D-073).
  const paymentsPage = paginate(account.payments, pageParam(sp.payments));
  const assessmentsPage = paginate(assessments, pageParam(sp.assessments));
  const now = new Date();
  const relatedIds = [id, ...account.payments.map((p) => p.id), ...grades.map((g) => g.id), ...account.schedule.map((a) => a.id)];
  // History is paged on its own ?history= param so it never clashes with other lists here (D-068).
  const historyWhere = { entityId: { in: relatedIds } };
  const { skip: historySkip, ...historyInfo } = pageInfo(await prisma.auditLog.count({ where: historyWhere }), pageParam(sp.history));
  const history = await prisma.auditLog.findMany({ where: historyWhere, orderBy: { occurredAt: "desc" }, skip: historySkip, take: historyInfo.size });
  const { totals } = account;
  const credit = totals.balance.isNegative();
  const next = account.schedule.flatMap((fa) => fa.installments).filter((i) => !i.cancelledAt && i.unpaid.gt(0)).sort((x, y) => +x.dueDate - +y.dueDate)[0];
  const feeOptions = prices.map((p) => ({ yearId: p.academicYearId, label: p.academicYear.label, price: p.amount.toFixed(2), installments: p.installmentCount }));

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Students", href: "/staff/students" }, { label: student.fullName }]} />
          <h1 className="text-3xl font-bold tracking-tight text-primary">{student.fullName}</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium tabular-nums">{student.studentNumber}</span> · {student.programme.code}: {student.programme.name} · {student.academicYear.label}, year {student.yearOfStudy}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/staff/reports/students/${student.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-semibold transition-colors hover:bg-muted">Full report</Link>
          <StatusBadge status={student.status} />
          {overdue && <Badge variant="destructive">Overdue fees</Badge>}
        </div>
      </div>
      {student.statusReason && <p className="-mt-4 text-sm text-muted-foreground">Status reason: {student.statusReason} (since {formatDate(student.statusChangedAt)})</p>}

      {/* ── Fees (D-053): headline first, then the plan, the payments, and rarely-used fee changes last ── */}
      <Card id="fees" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>Fees</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg bg-muted/40 p-4">
            <div>
              {credit ? (
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">In credit {formatMoney(totals.balance.abs())}</p>
              ) : totals.balance.isZero() ? (
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{totals.due.gt(0) ? "Paid in full" : "Nothing to pay"}</p>
              ) : (
                <p className="text-2xl font-bold tabular-nums">Owes {formatMoney(totals.balance)}</p>
              )}
              {totals.overdue.gt(0) ? (
                <p className="mt-1 text-sm font-medium text-destructive">{formatMoney(totals.overdue)} of this is overdue ({totals.worstDays} days late)</p>
              ) : next ? (
                <p className="mt-1 text-sm text-muted-foreground">Next payment: {formatMoney(next.unpaid)} due {formatDate(next.dueDate)}</p>
              ) : null}
              <p className="mt-1 text-xs text-muted-foreground">Charged {formatMoney(totals.due)} · received {formatMoney(totals.paid)}</p>
            </div>
            <RecordPayment
              studentId={id}
              studentName={student.fullName}
              owes={credit ? `In credit ${formatMoney(totals.balance.abs())}.` : totals.balance.isZero() ? "Paid in full." : `Owes ${formatMoney(totals.balance)}${totals.overdue.gt(0) ? `, ${formatMoney(totals.overdue)} of it overdue` : ""}.`}
              owed={totals.balance.gt(0) ? formatMoney(totals.balance) : null}
              today={todayISO()}
            />
          </div>

          <section className="grid gap-2" aria-labelledby="plan-h">
            <h3 id="plan-h" className="font-semibold">Payment plan</h3>
            {account.schedule.length === 0 ? (
              <p className="text-sm text-muted-foreground">No fee has been charged to this student yet. See <span className="font-medium text-foreground">Fee for this student</span> below.</p>
            ) : account.schedule.map((fa) => (
              <div key={fa.id} className="grid gap-2">
                <p className="text-sm">
                  <span className="font-medium">{fa.academicYear.label}:</span> {formatMoney(fa.netAmount)}
                  {fa.discountAmount.gt(0) && <span className="text-muted-foreground"> (price {formatMoney(fa.baseAmount)} minus {formatMoney(fa.discountAmount)} {fa.discountReason})</span>}
                </p>
                {fa.installments.length === 0 ? (
                  <p className="rounded-md bg-emerald-600/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">Nothing to pay for {fa.academicYear.label}: the discount covers the whole price, so there are no installments.</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Installment</TableHead><TableHead className="hidden sm:table-cell">Due</TableHead><TableHead className="hidden sm:table-cell text-right">Amount</TableHead><TableHead className="text-right">Still to pay</TableHead><TableHead className="hidden sm:table-cell">Status</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {fa.installments.map((i) => (
                        <TableRow key={i.id} className={i.cancelledAt ? "text-muted-foreground line-through" : ""}>
                          <TableCell>{i.sequence} of {fa.installments.length}<div className="text-xs text-muted-foreground sm:hidden">due {formatDate(i.dueDate)}</div><div className="mt-1 no-underline sm:hidden"><InstallmentStatus i={i} /></div></TableCell>
                          <TableCell className="hidden sm:table-cell">{formatDate(i.dueDate)}</TableCell>
                          <TableCell className="hidden sm:table-cell text-right tabular-nums">{formatMoney(i.amount)}</TableCell>
                          <TableCell className="text-right tabular-nums">{i.cancelledAt ? "–" : formatMoney(i.unpaid)}</TableCell>
                          <TableCell className="hidden sm:table-cell no-underline"><InstallmentStatus i={i} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            ))}
            {account.schedule.length > 0 && <p className="text-xs text-muted-foreground">Money received pays off the oldest installment first.</p>}
          </section>

          <section id="payments" className="grid scroll-mt-6 gap-2" aria-labelledby="paid-h">
            <h3 id="paid-h" className="font-semibold">Payments received</h3>
            {account.payments.length === 0 ? <p className="text-sm text-muted-foreground">No payments yet.</p> : (
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead className="hidden sm:table-cell">Reference</TableHead><TableHead className="hidden sm:table-cell">Type</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="hidden md:table-cell">Recorded by</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {paymentsPage.items.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{formatDate(p.receivedOn)}<div className="text-xs text-muted-foreground tabular-nums sm:hidden">{p.reference}{p.type === "REVERSAL" ? " · reversal" : ""}</div></TableCell>
                      <TableCell className="hidden sm:table-cell font-medium tabular-nums text-xs">{p.reference}</TableCell>
                      <TableCell className="hidden sm:table-cell">{p.type === "REVERSAL" ? <span className="text-destructive">Reversed: {p.note}</span> : <>Payment{p.method ? ` · ${p.method.replace("_", " ").toLowerCase()}` : ""}</>}{p.reversedBy && <Badge variant="outline" className="ml-2">Reversed</Badge>}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.type === "REVERSAL" ? "−" : ""}{formatMoney(p.amount)}</TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{p.recordedBy.name}</TableCell>
                      <TableCell>{p.type === "PAYMENT" && !p.reversedBy && <ReverseButton paymentId={p.id} reference={p.reference} />}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Pagination info={paymentsPage.info} path={`/staff/students/${id}`} params={sp} param="payments" hash="payments" noun="payments" />
            <p className="text-xs text-muted-foreground">Payments can&apos;t be edited or deleted. If one was wrong or bounced, use Reverse: it adds a correcting entry and keeps the history.</p>
          </section>

          <FeeChange
            studentId={id}
            currentYearId={student.academicYearId}
            options={feeOptions}
            charged={account.schedule.map((fa) => ({ yearId: fa.academicYearId, base: fa.baseAmount.toFixed(2), discount: fa.discountAmount.toFixed(2), reason: fa.discountReason ?? "", cut: fa.installments.some((i) => i.cancelledAt) }))}
            money={{ locale: appConfig.locale, currency: appConfig.currency }}
          />
        </CardContent>
      </Card>

      {/* ── Assessments & results (D-059): every assessment this student is on, with their work and mark ── */}
      <Card id="assessments" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>Assessments &amp; results ({assessments.length})</CardTitle>
          <CardDescription>
            {student.status === "ENROLLED"
              ? `Every ${student.programme.code} assessment, plus any other they handed in.`
              : "Only assessments they handed in or were graded on (they are no longer enrolled)."}{" "}
            Students see a mark only after it is published.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {assessments.length === 0 ? <p className="text-sm text-muted-foreground">No assessments for this student yet.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Assessment</TableHead><TableHead className="hidden md:table-cell">Deadline</TableHead><TableHead>Handed in</TableHead><TableHead className="text-right">Mark</TableHead><TableHead className="hidden sm:table-cell">Classification</TableHead><TableHead className="hidden sm:table-cell">Release</TableHead></TableRow></TableHeader>
              <TableBody>
                {assessmentsPage.items.map((a) => {
                  const latest = a.submissions[0]?.versions[0];
                  const g = gradeBy.get(a.id);
                  return (
                    <TableRow key={a.id} className="align-top">
                      <TableCell><Link href={`/staff/assessments/${a.id}`} className="font-medium text-primary hover:underline">{a.title}</Link><div className="text-xs text-muted-foreground">{a.module.code}: {a.module.title}</div><div className="text-xs text-muted-foreground md:hidden">Due {formatDateTime(a.deadline)}</div></TableCell>
                      <TableCell className="hidden md:table-cell text-sm whitespace-nowrap">{formatDateTime(a.deadline)}</TableCell>
                      <TableCell className="text-sm">
                        {latest ? (
                          <div className="grid gap-1">
                            <a href={`/api/files/${latest.id}`} className="hover:underline">{latest.originalFilename}</a>
                            <span className="text-xs text-muted-foreground">{formatDateTime(latest.submittedAt)}</span>
                            {latest.submittedAt > a.deadline && <LateBadge by={formatDuration(latest.submittedAt.getTime() - a.deadline.getTime())} />}
                          </div>
                        ) : now <= a.deadline ? <span className="text-muted-foreground">Not yet (still open)</span> : <span className="text-destructive">Not handed in</span>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{g ? (g.outcome === "NON_SUBMISSION" ? "Non-submission" : g.mark) : <span className="text-muted-foreground">–</span>}</TableCell>
                      <TableCell className="hidden sm:table-cell">{g ? <ClassBadge value={classify(g.mark, g.outcome)} /> : <span className="text-xs text-muted-foreground">–</span>}</TableCell>
                      <TableCell className="hidden sm:table-cell">{g ? <><ResultBadge status={g.resultStatus} />{g.withheldReason && <span className="ml-2 text-xs text-muted-foreground">{g.withheldReason.replace("_", " ").toLowerCase()}</span>}</> : <span className="text-xs text-muted-foreground">Not marked</span>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <Pagination info={assessmentsPage.info} path={`/staff/students/${id}`} params={sp} param="assessments" hash="assessments" noun="assessments" />
          {grades.length > 0 && (
            <ReleaseControls
              studentId={id}
              draft={grades.filter((g) => g.resultStatus === "DRAFT").length}
              published={grades.filter((g) => g.resultStatus === "PUBLISHED").length}
              withheld={grades.filter((g) => g.resultStatus === "WITHHELD").length}
              overdueFees={overdue}
            />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Full name</dt><dd className="font-medium">{student.fullName}</dd>
              <dt className="text-muted-foreground">Email</dt><dd className="font-medium break-all">{student.email}</dd>
              <dt className="text-muted-foreground">Date of birth</dt><dd className="font-medium">{formatDate(student.dateOfBirth)}</dd>
              <dt className="text-muted-foreground">Year of study</dt><dd className="font-medium">{student.yearOfStudy}</dd>
              <dt className="text-muted-foreground">Programme</dt><dd className="font-medium">{student.programme.code}: {student.programme.name}</dd>
              <dt className="text-muted-foreground">Academic year</dt><dd className="font-medium">{student.academicYear.label}</dd>
            </dl>
            <div className="grid justify-items-start gap-2">
              <EditStudent initial={{ id, fullName: student.fullName, email: student.email, dateOfBirth: student.dateOfBirth.toISOString().slice(0, 10), yearOfStudy: student.yearOfStudy }} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Enrolment status</CardTitle>
            <CardDescription>Only valid moves are offered; the database refuses any other change.</CardDescription>
          </CardHeader>
          <CardContent><StatusForm studentId={id} current={student.status} allowed={ALLOWED_TRANSITIONS[student.status]} /></CardContent>
        </Card>
      </div>

      <Card id="history" className="scroll-mt-6">
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>Append-only audit trail for this student, their fees, payments and grades.</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? <p className="text-sm text-muted-foreground">No changes recorded.</p> : (
            <ul className="grid gap-2 text-sm">
              {history.map((h) => (
                <li key={h.id.toString()} className="flex flex-wrap gap-x-3">
                  <span className="text-muted-foreground tabular-nums">{formatDateTime(h.occurredAt)}</span>
                  <span className="font-medium tabular-nums text-xs">{h.action}</span>
                  {h.reason && <span>“{h.reason}”</span>}
                </li>
              ))}
            </ul>
          )}
          <Pagination info={historyInfo} path={`/staff/students/${id}`} params={sp} param="history" hash="history" noun="entries" />
        </CardContent>
      </Card>
    </div>
  );
}

/** Paid / Overdue N days / Not due yet / Cancelled. Shown in its own column, or under the installment on phones (D-068). */
function InstallmentStatus({ i }: { i: { cancelledAt: Date | null; cancelReason: string | null; unpaid: { eq: (n: number) => boolean }; isOverdue: boolean; daysOverdue: number | null } }) {
  return (
    <>
      {i.cancelledAt ? <Badge variant="outline" title={i.cancelReason ?? ""}>Cancelled</Badge>
                            : i.unpaid.eq(0) ? <Badge className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">Paid</Badge>
                            : i.isOverdue ? <OverdueBadge days={i.daysOverdue ?? 0} />
                            : <Badge variant="outline">Not due yet</Badge>}
    </>
  );
}
