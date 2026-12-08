import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ClassBadge, LateBadge, OverdueBadge, ResultBadge, StatusBadge } from "@/components/badges";
import { PrintButton } from "@/components/print-button";
import { ReportNav } from "@/components/report-nav";
import { AppError } from "@/lib/errors";
import { pageStaff } from "@/lib/session";
import { formatDate, formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { studentReport } from "@/server/reports";

export const metadata = { title: "Student report" };

const METHOD: Record<string, string> = { BANK_TRANSFER: "Bank transfer", CARD: "Card", CASH: "Cash", CHEQUE: "Cheque", SPONSOR: "Sponsor", OTHER: "Other" };
const WITHHOLD: Record<string, string> = { FEES_OUTSTANDING: "Fees outstanding", ACADEMIC_MISCONDUCT: "Academic misconduct", MITIGATING_CIRCUMSTANCES: "Mitigating circumstances", ADMINISTRATIVE: "Administrative", OTHER: "Other" };
const SECTIONS = [
  { id: "details", label: "Details" },
  { id: "fees", label: "Fees & payments" },
  { id: "coursework", label: "Coursework & results" },
  { id: "history", label: "History" },
];
const th = "py-2 pr-3 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase";
const td = "py-2.5 pr-3 align-top";
/** Server component: rendered once per request, so reading the clock here is fine. */
const nowDate = () => new Date();

/**
 * One student's full report (D-110): read-only, grouped into sections with a jump list, printable (sidebar and
 * buttons hide, sections avoid page breaks). Everything comes from `studentReport` (server/reports.ts).
 */
export default async function StudentReportPage(props: PageProps<"/staff/reports/students/[id]">) {
  await pageStaff();
  const { id } = await props.params;
  const r = await studentReport(id).catch((e) => { if (e instanceof AppError && e.status === 404) notFound(); throw e; });
  const { student: s, account, modules, stats, timeline } = r;
  const t = account.totals;
  const credit = t.balance.isNegative();
  const initials = s.fullName.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const plans = [...account.schedule].reverse();
  const payments = [...account.payments].reverse();

  return (
    <div className="grid gap-6 print:gap-4">
      <div className="print:hidden"><Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Reports", href: "/staff/reports" }, { label: s.fullName }]} /></div>

      {/* Header */}
      <header className="overflow-hidden rounded-2xl border bg-card print:border-0">
        <div className="flex flex-wrap items-center gap-5 bg-navy px-6 py-6 text-white print:bg-transparent print:px-0 print:text-foreground">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-saffron text-xl font-extrabold text-[#2a1a00] print:hidden" aria-hidden>{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-[0.08em] text-mist uppercase print:text-muted-foreground">Student report</p>
            <h1 className="mt-0.5 text-3xl font-bold tracking-tight">{s.fullName}</h1>
            <p className="mt-1 text-sm text-mist tabular-nums print:text-muted-foreground">{s.studentNumber} · {s.programme.code}: {s.programme.name} · Year {s.yearOfStudy} of {s.programme.durationYears}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status} />
            {t.overdue.gt(0) && <OverdueBadge days={t.worstDays} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm text-muted-foreground print:px-0">
          <span>Prepared {formatDateTime(nowDate())} · figures as of {formatDate(new Date(account.asOf))}</span>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link href={`/staff/students/${s.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-lg border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted">
              Open student record<ArrowUpRight className="size-4" aria-hidden />
            </Link>
            <PrintButton />
          </div>
        </div>
      </header>

      {/* Key figures */}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-4 lg:grid-cols-4 print:grid-cols-4">
        <Tile label={credit ? "In credit" : "Still to pay"} value={formatMoney(t.balance.abs())} sub={`${formatMoney(t.paid)} paid of ${formatMoney(t.due)}`} tone={credit ? "text-ok" : undefined} />
        <Tile label="Overdue" value={formatMoney(t.overdue)} sub={t.overdue.gt(0) ? `oldest ${t.worstDays} ${t.worstDays === 1 ? "day" : "days"} late` : t.onHold.gt(0) ? `${formatMoney(t.onHold)} on hold (deferred)` : "nothing late"} tone={t.overdue.gt(0) ? "text-destructive" : undefined} />
        <Tile label="Average mark" value={stats.average == null ? "–" : stats.average.toFixed(1)} sub={`${stats.published} published of ${stats.marked} marked`} />
        <Tile label="Handed in" value={`${stats.handedIn} of ${stats.assessments}`} sub={[stats.late && `${stats.late} late`, stats.missing && `${stats.missing} missing`].filter(Boolean).join(" · ") || "none late or missing"} tone={stats.missing ? "text-destructive" : undefined} />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[12rem_minmax(0,1fr)]">
        <ReportNav sections={SECTIONS} />

        <div className="grid min-w-0 gap-6">
          {/* 1. Details */}
          <Section id="details" n={1} title="Details">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Item label="Full name" value={s.fullName} />
              <Item label="Student number" value={s.studentNumber} />
              <Item label="Email" value={<a href={`mailto:${s.email}`} className="hover:underline">{wrapEmail(s.email)}</a>} />
              <Item label="Date of birth" value={formatDate(s.dateOfBirth)} />
              <Item label="Programme" value={`${s.programme.code}: ${s.programme.name}`} sub={`${s.programme.durationYears} ${s.programme.durationYears === 1 ? "year" : "years"}`} />
              <Item label="Academic year" value={s.academicYear.label} sub={`Year ${s.yearOfStudy} of study`} />
              <Item label="Enrolment status" value={<StatusBadge status={s.status} />} sub={`since ${formatDate(s.statusChangedAt)}`} />
              {s.statusReason && <Item label="Status reason" value={s.statusReason} />}
              <Item label="On record since" value={formatDate(s.createdAt)} />
            </dl>
          </Section>

          {/* 2. Fees */}
          <Section id="fees" n={2} title="Fees & payments" note="Payments clear the oldest installment first. Cancelled installments are not owed.">
            {plans.length === 0 ? <Empty>No fees charged.</Empty> : plans.map((plan) => {
              const firstUnpaid = plan.installments.find((i) => !i.cancelledAt && i.unpaid.gt(0) && !i.isOnHold);
              return (
                <div key={plan.id} className="mb-5 break-inside-avoid last:mb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="font-semibold">{plan.academicYear.label}</h3>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {plan.discountAmount.gt(0) && <>{formatMoney(plan.baseAmount)} − {formatMoney(plan.discountAmount)} discount{plan.discountReason ? ` (${plan.discountReason})` : ""} = </>}
                      <b className="text-foreground">{formatMoney(plan.netAmount)}</b> in {plan.installments.length} {plan.installments.length === 1 ? "installment" : "installments"}
                    </p>
                  </div>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead><tr className="border-b"><th className={th}>#</th><th className={th}>Due</th><th className={cn(th, "text-right")}>Amount</th><th className={cn(th, "text-right")}>Still to pay</th><th className={th}>Status</th></tr></thead>
                      <tbody>
                        {plan.installments.map((i) => (
                          <tr key={i.id} className={cn("border-b last:border-0", i.cancelledAt && "text-muted-foreground")}>
                            <td className={cn(td, i.cancelledAt && "line-through")}>{i.sequence} of {plan.installments.length}</td>
                            <td className={cn(td, "tabular-nums", i.cancelledAt && "line-through")}>{formatDate(i.dueDate)}</td>
                            <td className={cn(td, "text-right tabular-nums", i.cancelledAt && "line-through")}>{formatMoney(i.amount)}</td>
                            <td className={cn(td, "text-right font-medium tabular-nums")}>{i.cancelledAt ? "–" : formatMoney(i.unpaid)}</td>
                            <td className={td}>
                              {i.cancelledAt ? <Chip cls="bg-muted text-muted-foreground">Cancelled</Chip>
                                : i.unpaid.isZero() ? <Chip cls="bg-[#e7f5ee] text-ok">Paid</Chip>
                                : i.isOverdue ? <OverdueBadge days={i.daysOverdue ?? 0} />
                                : i.isOnHold ? <Chip cls="bg-amber-50 text-amber-800">On hold (deferred)</Chip>
                                : <Chip cls={i === firstUnpaid ? "bg-saffron-tint text-[#8a5300]" : "bg-muted text-muted-foreground"}>{i === firstUnpaid ? "Next" : "Not due yet"}</Chip>}
                              {i.cancelReason && <span className="mt-1 block text-xs text-muted-foreground">{i.cancelReason}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}

            <h3 className="mt-6 mb-2 font-semibold">Payments received</h3>
            {payments.length === 0 ? <Empty>No payments yet.</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-sm">
                  <thead><tr className="border-b"><th className={th}>Received</th><th className={th}>Reference</th><th className={th}>Method</th><th className={th}>Recorded by</th><th className={cn(th, "text-right")}>Amount</th></tr></thead>
                  <tbody>
                    {payments.map((p) => {
                      const rev = p.type === "REVERSAL";
                      return (
                        <tr key={p.id} className="border-b last:border-0">
                          <td className={cn(td, "tabular-nums")}>{formatDate(p.receivedOn)}</td>
                          <td className={td}>
                            <span className="font-mono text-[13px]">{p.reference}</span>
                            {rev && <span className="block text-xs text-muted-foreground">Reversal{p.note ? `: ${p.note}` : ""}</span>}
                            {p.reversedBy && <span className="block text-xs text-muted-foreground">Reversed by {p.reversedBy.reference}</span>}
                          </td>
                          <td className={td}>{p.method ? METHOD[p.method] : "–"}</td>
                          <td className={cn(td, "text-muted-foreground")}>{p.recordedBy.name}</td>
                          <td className={cn(td, "text-right font-semibold tabular-nums", rev && "text-destructive")}>{rev ? "−" : ""}{formatMoney(p.amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot><tr className="border-t-2"><td colSpan={4} className={cn(td, "font-semibold")}>Total received</td><td className={cn(td, "text-right font-bold tabular-nums")}>{formatMoney(t.paid)}</td></tr></tfoot>
                </table>
              </div>
            )}
          </Section>

          {/* 3. Coursework & results */}
          <Section id="coursework" n={3} title="Coursework & results" note="Averages use published marks only, the same marks the student sees.">
            {modules.length === 0 ? <Empty>No assessments for this student.</Empty> : modules.map((m) => (
              <div key={m.id} className="mb-5 break-inside-avoid last:mb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{m.code} <span className="font-normal text-muted-foreground">{m.title}</span></h3>
                  <span className="text-sm text-muted-foreground">Average <b className="text-foreground tabular-nums">{m.average == null ? "–" : m.average.toFixed(1)}</b></span>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead><tr className="border-b"><th className={th}>Assessment</th><th className={th}>Deadline</th><th className={th}>Handed in</th><th className={cn(th, "text-right")}>Mark</th><th className={th}>Band</th><th className={th}>Result</th></tr></thead>
                    <tbody>
                      {m.items.map((w) => (
                        <tr key={w.id} className="border-b last:border-0">
                          <td className={cn(td, "font-medium")}>{w.title}</td>
                          <td className={cn(td, "whitespace-nowrap tabular-nums")}>{formatDateTime(w.deadline)}</td>
                          <td className={td}>
                            {w.latest ? (
                              <>
                                <span className="tabular-nums">{formatDateTime(w.latest.submittedAt)}</span>
                                {w.late && <span className="ml-1.5"><LateBadge by={formatDuration(w.latest.submittedAt.getTime() - w.deadline.getTime())} /></span>}
                                <span className="block text-xs text-muted-foreground">{w.latest.originalFilename} · {w.versions} {w.versions === 1 ? "version" : "versions"}</span>
                              </>
                            ) : w.missing ? <Chip cls="bg-destructive/10 text-destructive">Not handed in</Chip> : <span className="text-muted-foreground">Not yet due</span>}
                          </td>
                          <td className={cn(td, "text-right font-semibold tabular-nums")}>{w.grade ? (w.grade.outcome === "NON_SUBMISSION" ? "Non-sub." : w.grade.mark ?? "–") : "–"}</td>
                          <td className={td}>{w.grade?.band ? <ClassBadge value={w.grade.band} /> : <span className="text-muted-foreground">–</span>}</td>
                          <td className={td}>
                            {w.grade ? (
                              <>
                                <ResultBadge status={w.grade.status} />
                                {w.grade.status === "WITHHELD" && <span className="mt-1 block text-xs text-muted-foreground">{w.grade.withheldReason ? WITHHOLD[w.grade.withheldReason] : ""}{w.grade.withheldNote ? `: ${w.grade.withheldNote}` : ""}</span>}
                                <span className="mt-1 block text-xs text-muted-foreground">Marked by {w.grade.markedBy}, {formatDate(w.grade.markedAt)}</span>
                              </>
                            ) : <span className="text-muted-foreground">Not marked</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </Section>

          {/* 4. History */}
          <Section id="history" n={4} title="History" note="From the audit log, newest first (last 100 entries). Covers the student, their fees, payments and marks.">
            {timeline.length === 0 ? <Empty>No changes recorded.</Empty> : (
              <ol className="relative grid gap-4 border-l-2 border-border pl-5">
                {timeline.map((h) => (
                  <li key={h.id} className="relative break-inside-avoid">
                    <span className="absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-card bg-primary" aria-hidden />
                    <p className="text-sm"><span className="font-semibold">{h.what}</span> <span className="text-muted-foreground">by {h.by}</span></p>
                    {h.reason && <p className="text-sm text-muted-foreground">“{h.reason}”</p>}
                    <p className="text-xs text-muted-foreground tabular-nums">{formatDateTime(h.at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ id, n, title, note, children }: { id: string; n: number; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-h`} className="scroll-mt-6 outline-none rounded-2xl border bg-card p-5 sm:p-6 print:rounded-none print:border-0 print:border-t print:px-0">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-registry-tint text-sm font-bold text-primary" aria-hidden>{n}</span>
        <div>
          <h2 id={`${id}-h`} className="text-lg font-bold">{title}</h2>
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 sm:p-5 print:rounded-lg print:p-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function Item({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 break-words font-medium">{value}</dd>
      {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
    </div>
  );
}

function Chip({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", cls)}>{children}</span>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-muted/50 px-4 py-5 text-center text-sm text-muted-foreground">{children}</p>;
}

/**
 * Lets a long email wrap at sensible points (before "@", after each ".") instead of mid-word (D-112).
 * `break-words` on the field is still the last resort for a single part longer than the column.
 */
function wrapEmail(email: string) {
  const [user, domain = ""] = email.split("@");
  const parts = domain.split(".");
  return (
    <>
      {user}<wbr />@{parts.map((p, i) => <span key={i}>{p}{i < parts.length - 1 && <>.<wbr /></>}</span>)}
    </>
  );
}
