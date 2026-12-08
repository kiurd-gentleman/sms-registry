import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ClipboardList, History as HistoryIcon, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { pageInfo, pageParam, paginate } from "@/lib/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ClassBadge, LateBadge, OverdueBadge, ResultBadge, StatusBadge } from "@/components/badges";
import { prisma } from "@/lib/db";
import { appConfig, todayISO } from "@/lib/config";
import { formatDate, formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { getStudentAccount, hasOverdueFees } from "@/server/fees";
import { classify } from "@/server/results";
import { actionText } from "@/server/reports";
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
  const next = account.schedule.flatMap((fa) => fa.installments).filter((i) => !i.cancelledAt && i.unpaid.gt(0) && !i.isOnHold).sort((x, y) => +x.dueDate - +y.dueDate)[0];
  const feeOptions = prices.map((p) => ({ yearId: p.academicYearId, label: p.academicYear.label, price: p.amount.toFixed(2), installments: p.installmentCount }));

  // History in plain words (same wording as the student report, D-110), with who did it.
  const actorIds = [...new Set(history.filter((h) => h.actorType === "STAFF" && h.actorId).map((h) => h.actorId!))];
  const staffNames = new Map((await prisma.staffUser.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const by = (h: (typeof history)[number]) => (h.actorType === "STAFF" ? (staffNames.get(h.actorId ?? "") ?? "Staff") : h.actorType === "STUDENT" ? "Student" : "System");

  // Key figures (D-123): what staff check first when they open a record.
  const published = grades.filter((g) => g.resultStatus === "PUBLISHED" && g.mark != null).map((g) => g.mark!);
  const average = published.length ? published.reduce((a, b) => a + b, 0) / published.length : null;
  const handedIn = assessments.filter((a) => a.submissions[0]?.versions[0]).length;
  const missing = assessments.filter((a) => !a.submissions[0]?.versions[0] && now > a.deadline).length;
  const paidPct = totals.due.gt(0) ? Math.min(100, Math.round(totals.paid.div(totals.due).toNumber() * 100)) : 100;
  const initials = student.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const late = totals.overdue.gt(0);

  return (
    <div className="grid gap-6">
      <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Students", href: "/staff/students" }, { label: student.fullName }]} />

      {/* ── Header (D-123): who this is, status, and the record's actions ── */}
      <header className="overflow-hidden rounded-2xl border bg-card">
        <div className="flex flex-wrap items-center gap-5 bg-navy px-6 py-6 text-white">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-saffron text-xl font-extrabold text-[#2a1a00]" aria-hidden>{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-[0.08em] text-mist uppercase">Student record</p>
            <h1 className="mt-0.5 truncate text-3xl font-bold tracking-tight">{student.fullName}</h1>
            <p className="mt-1 text-sm text-mist tabular-nums">{student.studentNumber} · {student.programme.code}: {student.programme.name} · {student.academicYear.label}, year {student.yearOfStudy} of {student.programme.durationYears}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Solid pills: the tinted badges used on white cards disappear on navy. */}
            <span className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs font-semibold", student.status === "ENROLLED" ? "bg-emerald-500 text-white" : student.status === "WITHDRAWN" ? "bg-white text-navy" : "bg-white/15 text-white ring-1 ring-white/30")}>{STATUS_LABEL[student.status] ?? student.status}</span>
            {overdue && <span className="inline-flex h-7 items-center rounded-full bg-[#e0625a] px-3 text-xs font-semibold text-white">Overdue fees</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm text-muted-foreground">
          <span>
            {STATUS_LABEL[student.status] ?? student.status} since {formatDate(student.statusChangedAt)}
            {student.statusReason && <> · <span className="text-foreground">“{student.statusReason}”</span></>}
          </span>
          <Link href={`/staff/reports/students/${student.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted">
            Full report<ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </header>

      {/* ── Key figures ── */}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile href="#fees" label={credit ? "In credit" : "Still to pay"} value={formatMoney(totals.balance.abs())} sub={`${formatMoney(totals.paid)} paid of ${formatMoney(totals.due)}`} tone={credit ? "text-ok" : undefined} />
        <Tile href="#fees" label="Overdue" value={formatMoney(totals.overdue)} sub={late ? `oldest ${totals.worstDays} ${totals.worstDays === 1 ? "day" : "days"} late` : totals.onHold.gt(0) ? `${formatMoney(totals.onHold)} on hold (deferred)` : "nothing late"} tone={late ? "text-destructive" : undefined} />
        <Tile href="#assessments" label="Average mark" value={average == null ? "–" : average.toFixed(1)} sub={`${published.length} published of ${grades.length} marked`} />
        <Tile href="#assessments" label="Handed in" value={`${handedIn} of ${assessments.length}`} sub={missing ? `${missing} missing` : "none missing"} tone={missing ? "text-destructive" : undefined} />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          {/* ── Fees (D-053): headline first, then the plan, the payments, and rarely-used fee changes last ── */}
          <Section id="fees" icon={Wallet} title="Fees">
            <div className="grid gap-6">
              <div className={cn("flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4 sm:p-5", late ? "border-destructive/25 bg-destructive/5" : "bg-muted/40")}>
                <div className="min-w-0 flex-1">
                  {credit ? (
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">In credit {formatMoney(totals.balance.abs())}</p>
                  ) : totals.balance.isZero() ? (
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{totals.due.gt(0) ? "Paid in full" : "Nothing to pay"}</p>
                  ) : (
                    <p className="text-2xl font-bold tabular-nums">Owes {formatMoney(totals.balance)}</p>
                  )}
                  {late ? (
                    <p className="mt-1 text-sm font-medium text-destructive">{formatMoney(totals.overdue)} of this is overdue ({totals.worstDays} days late)</p>
                  ) : totals.onHold.gt(0) ? (
                    <p className="mt-1 text-sm text-muted-foreground">{formatMoney(totals.onHold)} past its due date is on hold while the student is deferred. It counts as overdue again if they return.</p>
                  ) : next ? (
                    <p className="mt-1 text-sm text-muted-foreground">Next payment: {formatMoney(next.unpaid)} due {formatDate(next.dueDate)}</p>
                  ) : null}
                  {totals.due.gt(0) && (
                    <div className="mt-3 max-w-md">
                      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Share of fees paid" aria-valuenow={paidPct} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${paidPct}%` }} />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{paidPct}% paid · charged {formatMoney(totals.due)} · received {formatMoney(totals.paid)}</p>
                    </div>
                  )}
                </div>
                <RecordPayment
                  studentId={id}
                  studentName={student.fullName}
                  owes={credit ? `In credit ${formatMoney(totals.balance.abs())}.` : totals.balance.isZero() ? "Paid in full." : `Owes ${formatMoney(totals.balance)}${late ? `, ${formatMoney(totals.overdue)} of it overdue` : ""}.`}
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
                      <div className="overflow-hidden rounded-xl border">
                        <Table>
                          <TableHeader className="bg-muted/40"><TableRow><TableHead className="pl-4">Installment</TableHead><TableHead className="hidden sm:table-cell">Due</TableHead><TableHead className="hidden sm:table-cell text-right">Amount</TableHead><TableHead className="text-right">Still to pay</TableHead><TableHead className="hidden sm:table-cell pr-4">Status</TableHead></TableRow></TableHeader>
                          <TableBody>
                            {fa.installments.map((i) => (
                              <TableRow key={i.id} className={i.cancelledAt ? "text-muted-foreground" : ""}>
                                <TableCell className="pl-4"><span className={i.cancelledAt ? "line-through" : ""}>{i.sequence} of {fa.installments.length}</span><div className="text-xs text-muted-foreground sm:hidden">due {formatDate(i.dueDate)}</div><div className="mt-1 sm:hidden"><InstallmentStatus i={i} /></div></TableCell>
                                <TableCell className={cn("hidden sm:table-cell", i.cancelledAt && "line-through")}>{formatDate(i.dueDate)}</TableCell>
                                <TableCell className={cn("hidden sm:table-cell text-right tabular-nums", i.cancelledAt && "line-through")}>{formatMoney(i.amount)}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums">{i.cancelledAt ? "–" : formatMoney(i.unpaid)}</TableCell>
                                <TableCell className="hidden sm:table-cell pr-4"><InstallmentStatus i={i} /></TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                ))}
                {account.schedule.length > 0 && <p className="text-xs text-muted-foreground">Money received pays off the oldest installment first. Withdrawing cancels installments due after that day.</p>}
              </section>

              <section id="payments" className="grid scroll-mt-6 gap-2" aria-labelledby="paid-h">
                <h3 id="paid-h" className="font-semibold">Payments received</h3>
                {account.payments.length === 0 ? <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No payments yet.</p> : (
                  <div className="overflow-hidden rounded-xl border">
                    <Table>
                      <TableHeader className="bg-muted/40"><TableRow><TableHead className="pl-4">Date</TableHead><TableHead className="hidden sm:table-cell">Reference</TableHead><TableHead className="hidden sm:table-cell">Type</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="hidden md:table-cell">Recorded by</TableHead><TableHead className="pr-4"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
                      <TableBody>
                        {paymentsPage.items.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell className="pl-4">{formatDate(p.receivedOn)}<div className="text-xs text-muted-foreground tabular-nums sm:hidden">{p.reference}{p.type === "REVERSAL" ? " · reversal" : ""}</div></TableCell>
                            <TableCell className="hidden sm:table-cell font-mono text-xs">{p.reference}</TableCell>
                            <TableCell className="hidden sm:table-cell">{p.type === "REVERSAL" ? <span className="text-destructive">Reversed: {p.note}</span> : <>Payment{p.method ? ` · ${p.method.replace("_", " ").toLowerCase()}` : ""}</>}{p.reversedBy && <Badge variant="outline" className="ml-2">Reversed</Badge>}</TableCell>
                            <TableCell className={cn("text-right font-medium tabular-nums", p.type === "REVERSAL" && "text-destructive")}>{p.type === "REVERSAL" ? "−" : ""}{formatMoney(p.amount)}</TableCell>
                            <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{p.recordedBy.name}</TableCell>
                            <TableCell className="pr-4 text-right">{p.type === "PAYMENT" && !p.reversedBy && <ReverseButton paymentId={p.id} reference={p.reference} />}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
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
            </div>
          </Section>

          {/* ── Assessments & results (D-059): every assessment this student is on, with their work and mark ── */}
          <Section
            id="assessments"
            icon={ClipboardList}
            title={`Assessments & results (${assessments.length})`}
            note={`${student.status === "ENROLLED" ? `Every ${student.programme.code} assessment, plus any other they handed in.` : "Only assessments they handed in or were graded on (they are no longer enrolled)."} Students see a mark only after it is published.`}
          >
            <div className="grid gap-4">
              {assessments.length === 0 ? <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No assessments for this student yet.</p> : (
                <div className="overflow-hidden rounded-xl border">
                  <Table>
                    <TableHeader className="bg-muted/40"><TableRow><TableHead className="pl-4">Assessment</TableHead><TableHead className="hidden md:table-cell">Deadline</TableHead><TableHead>Handed in</TableHead><TableHead className="text-right">Mark</TableHead><TableHead className="hidden sm:table-cell">Classification</TableHead><TableHead className="hidden sm:table-cell pr-4">Release</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {assessmentsPage.items.map((a) => {
                        const latest = a.submissions[0]?.versions[0];
                        const g = gradeBy.get(a.id);
                        return (
                          <TableRow key={a.id} className="align-top">
                            <TableCell className="pl-4"><Link href={`/staff/assessments/${a.id}`} className="font-medium text-primary hover:underline">{a.title}</Link><div className="text-xs text-muted-foreground">{a.module.code}: {a.module.title}</div><div className="text-xs text-muted-foreground md:hidden">Due {formatDateTime(a.deadline)}</div></TableCell>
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
                            <TableCell className="text-right text-base font-semibold tabular-nums">{g ? (g.outcome === "NON_SUBMISSION" ? <span className="text-sm font-normal">Non-submission</span> : g.mark) : <span className="text-muted-foreground">–</span>}</TableCell>
                            <TableCell className="hidden sm:table-cell">{g ? <ClassBadge value={classify(g.mark, g.outcome)} /> : <span className="text-xs text-muted-foreground">–</span>}</TableCell>
                            <TableCell className="hidden sm:table-cell pr-4">{g ? <><ResultBadge status={g.resultStatus} />{g.withheldReason && <span className="ml-2 text-xs text-muted-foreground">{g.withheldReason.replace("_", " ").toLowerCase()}</span>}</> : <span className="text-xs text-muted-foreground">Not marked</span>}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
              <Pagination info={assessmentsPage.info} path={`/staff/students/${id}`} params={sp} param="assessments" hash="assessments" noun="assessments" />
              {grades.length > 0 && (
                <div className="rounded-xl bg-muted/40 p-4">
                  <ReleaseControls
                    studentId={id}
                    draft={grades.filter((g) => g.resultStatus === "DRAFT").length}
                    published={grades.filter((g) => g.resultStatus === "PUBLISHED").length}
                    withheld={grades.filter((g) => g.resultStatus === "WITHHELD").length}
                    overdueFees={overdue}
                  />
                </div>
              )}
            </div>
          </Section>

          {/* ── History: append-only audit trail, in plain words, newest first ── */}
          <Section id="history" icon={HistoryIcon} title="History" note="Every change to this student, their fees, payments and grades. Nothing here can be edited or removed.">
            {history.length === 0 ? <p className="text-sm text-muted-foreground">No changes recorded.</p> : (
              <ol className="relative grid gap-4 border-l pl-5">
                {history.map((h) => (
                  <li key={h.id.toString()} className="relative">
                    <span aria-hidden className="absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full bg-primary ring-4 ring-card" />
                    <p className="text-sm font-medium">{actionText(h.action)}</p>
                    {h.reason && <p className="text-sm text-muted-foreground">“{h.reason}”</p>}
                    <p className="text-xs text-muted-foreground tabular-nums">{by(h)} · {formatDateTime(h.occurredAt)}</p>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-4"><Pagination info={historyInfo} path={`/staff/students/${id}`} params={sp} param="history" hash="history" noun="entries" /></div>
          </Section>
        </div>

        {/* ── Side column: details and status, next to the money and marks on wide screens ── */}
        <aside className="grid gap-6">
          <Section
            id="details"
            icon={UserRound}
            title="Details"
            action={<EditStudent initial={{ id, fullName: student.fullName, email: student.email, dateOfBirth: student.dateOfBirth.toISOString().slice(0, 10), yearOfStudy: student.yearOfStudy }} />}
          >
            <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1">
              {([
                ["Full name", student.fullName],
                ["Email", <a key="e" href={`mailto:${student.email}`} className="break-all hover:underline">{student.email}</a>],
                ["Date of birth", formatDate(student.dateOfBirth)],
                ["Programme", `${student.programme.code}: ${student.programme.name}`],
                ["Academic year", `${student.academicYear.label} · year ${student.yearOfStudy} of ${student.programme.durationYears}`],
              ] as [string, React.ReactNode][]).map(([l, v]) => (
                <div key={l} className="min-w-0">
                  <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{l}</dt>
                  <dd className="mt-0.5 font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section id="status" icon={ShieldCheck} title="Enrolment status" note="Only valid moves are offered; the database refuses any other change.">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge status={student.status} />
              <span className="text-muted-foreground">since {formatDate(student.statusChangedAt)}</span>
            </div>
            <StatusForm studentId={id} current={student.status} allowed={ALLOWED_TRANSITIONS[student.status]} />
          </Section>
        </aside>
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = { ENROLLED: "Enrolled", DEFERRED: "Deferred", WITHDRAWN: "Withdrawn", COMPLETED: "Completed" };

/** A record section (D-123): icon chip + title + optional note and action, as on the report and profile pages. */
function Section({ id, icon: Icon, title, note, action, children }: { id: string; icon: LucideIcon; title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="min-w-0 scroll-mt-6 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-registry-tint text-primary" aria-hidden><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-h`} className="text-lg font-bold">{title}</h2>
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Key-figure tile; links to the section it summarises. */
function Tile({ href, label, value, sub, tone }: { href: string; label: string; value: string; sub: string; tone?: string }) {
  return (
    <a href={href} className="rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 sm:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </a>
  );
}

/** Paid / Overdue N days / On hold (deferred, D-154) / Not due yet / Cancelled. Shown in its own column, or under the installment on phones (D-068). */
function InstallmentStatus({ i }: { i: { cancelledAt: Date | null; cancelReason: string | null; unpaid: { eq: (n: number) => boolean }; isOverdue: boolean; daysOverdue: number | null; isOnHold: boolean } }) {
  return (
    <>
      {i.cancelledAt ? <Badge variant="outline" title={i.cancelReason ?? ""}>Cancelled</Badge>
                            : i.unpaid.eq(0) ? <Badge className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">Paid</Badge>
                            : i.isOverdue ? <OverdueBadge days={i.daysOverdue ?? 0} />
                            : i.isOnHold ? <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800" title="Past its due date, but the student is deferred, so it isn't overdue">On hold (deferred)</Badge>
                            : <Badge variant="outline">Not due yet</Badge>}
    </>
  );
}
