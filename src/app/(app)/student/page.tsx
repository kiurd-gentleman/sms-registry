import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { PortalHero } from "@/components/panel-shell";
import { paginate, pageParam } from "@/lib/pagination";
import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { OverdueBadge } from "@/components/badges";
import { pageStudent } from "@/lib/session";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentAccount } from "@/server/fees";
import { listAssessmentsForStudent, submissionWindow } from "@/server/assessments";
import { StudentAssessmentCard } from "@/components/student-assessment-card";
import { FeeRing } from "@/components/fee-ring";
import { studentMarksheet } from "@/server/results";

const STATUS_PILL: Record<string, string> = {
  ENROLLED: "bg-[#4ade80]/15 text-[#86efac]",
  DEFERRED: "bg-saffron/20 text-saffron",
  WITHDRAWN: "bg-[#ff9b93]/15 text-[#ffb4ae]",
  COMPLETED: "bg-white/15 text-white",
};
/** Band colours in the portal: Distinction = saffron (D-055). */
const BAND: Record<string, { bar: string; chip: string }> = {
  Distinction: { bar: "bg-saffron", chip: "bg-saffron text-[#2a1a00]" },
  Merit: { bar: "bg-band-merit", chip: "bg-band-merit text-white" },
  Pass: { bar: "bg-band-pass", chip: "bg-band-pass text-white" },
  Fail: { bar: "bg-band-fail", chip: "bg-band-fail text-white" },
};
/** Server component: rendered once per request, so reading the clock here is fine. */
const nowMs = () => Date.now();
const pill = "rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap";

/** Student overview (D-103 look): indigo hero with headline numbers, saffron countdown, fees ring, assessment cards, results. */
export default async function StudentHome(props: PageProps<"/student">) {
  const me = await pageStudent();
  const sp = await props.searchParams;
  const [account, { student, assessments }, marks] = await Promise.all([getStudentAccount(me.id), listAssessmentsForStudent(me.id), studentMarksheet(me.id)]);
  const assessmentsPage = paginate(assessments, pageParam(sp.page)); // D-073
  const t = account.totals;
  const next = account.schedule.flatMap((a) => a.installments).find((i) => !i.cancelledAt && i.unpaid.gt(0) && !i.isOnHold);
  // The nearest deadline the student can still act on drives the saffron banner (D-055).
  const urgent = student.status === "ENROLLED"
    ? assessments
        .filter((a) => submissionWindow(a, Boolean(a.submission)).kind === "open" && !a.submission)
        .sort((a, b) => a.deadline.getTime() - b.deadline.getTime())[0]
    : undefined;
  const paidShare = t.due.gt(0) ? Math.min(100, Math.max(0, Math.round(t.paid.div(t.due).mul(100).toNumber()))) : 100;
  const published = marks.filter((m) => m.result_status === "PUBLISHED" && m.mark != null);
  const average = published.length ? (published.reduce((a, m) => a + m.mark!, 0) / published.length).toFixed(1) : null;
  const handedIn = assessments.filter((a) => a.submission).length;
  const plan = account.schedule.find((a) => a.academicYearId === student.academicYearId) ?? account.schedule.at(-1);
  const planRows = (plan?.installments ?? []).filter((i) => !i.cancelledAt);
  const firstUnpaid = planRows.find((i) => i.unpaid.gt(0) && !i.isOnHold);
  const msLeft = urgent ? Math.max(0, urgent.deadline.getTime() - nowMs()) : 0;
  const daysLeft = Math.floor(msLeft / 864e5);
  const hoursLeft = Math.floor((msLeft % 864e5) / 36e5);

  return (
    <div className="grid gap-6">
      <PortalHero>
        <div className="[&_a]:text-portal-soft [&_a:hover]:text-white [&_ol]:text-portal-soft [&_span]:text-portal-soft"><Breadcrumbs items={[{ label: "Home" }]} /></div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[2.25rem] font-extrabold tracking-tight sm:text-[2.75rem]">Hello, {student.fullName.split(" ")[0]}</h1>
              <span className={cn(pill, "capitalize", STATUS_PILL[student.status])}>{student.status.toLowerCase()}</span>
            </div>
            <p className="mt-1.5 text-[15px] text-portal-soft tabular-nums">
              {student.studentNumber} · {student.programme.name} · Year {student.yearOfStudy} of {student.programme.durationYears}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <HeroStat label="Average mark" value={average ?? "–"} />
            <HeroStat label="Handed in" value={String(handedIn)} sub={`of ${assessments.length}`} />
            <HeroStat label={t.balance.isNegative() ? "In credit" : "Still to pay"} value={formatMoney(t.balance.abs())} />
          </dl>
        </div>
      </PortalHero>

      <div className="relative -mt-20 grid gap-6">
        {urgent ? (
          <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-saffron px-5 py-5 text-[#2a1a00] shadow-[0_20px_40px_-12px_rgba(38,33,92,0.35)] sm:px-6">
            <div className="flex gap-2" aria-hidden>
              <CountBox value={String(daysLeft)} unit={daysLeft === 1 ? "day" : "days"} />
              <CountBox value={String(hoursLeft).padStart(2, "0")} unit="hours" />
            </div>
            <div className="min-w-0 flex-[1_1_18rem]">
              <p className="text-xs font-bold tracking-[0.06em] uppercase">Next deadline</p>
              <p className="mt-0.5 text-xl font-extrabold">{urgent.module.title}: {urgent.title}</p>
              <p className="mt-0.5 text-sm">Due {formatDateTime(urgent.deadline)}. You haven&apos;t uploaded anything yet; you can replace it until the deadline.</p>
            </div>
            <Link href={`/student/assessments/${urgent.id}`} className="inline-flex h-12 items-center gap-2 rounded-xl bg-portal px-5 text-[15px] font-bold text-white transition-colors hover:bg-portal-deep">
              <Upload className="size-[18px]" aria-hidden />Upload your work
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border bg-card px-6 py-5 shadow-[0_20px_40px_-20px_rgba(38,33,92,0.3)]">
            <p className="font-bold">Nothing due for you to upload right now.</p>
            <p className="text-sm text-muted-foreground">New assessments appear below as soon as they open.</p>
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">My fees{plan ? ` · ${plan.academicYear.label}` : ""}</h2>
              <Link href="/student/fees" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Details <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-5">
              <FeeRing share={paidShare} />
              <dl className="grid gap-2.5 text-sm">
                <div><dt className="text-muted-foreground">Paid</dt><dd className="text-lg font-extrabold tabular-nums">{formatMoney(t.paid)}</dd></div>
                <div><dt className="text-muted-foreground">{t.balance.isNegative() ? "In credit" : "Still to pay"}</dt><dd className={cn("text-lg font-extrabold tabular-nums", t.balance.isNegative() && "text-ok")}>{formatMoney(t.balance.abs())}</dd></div>
              </dl>
            </div>
            {t.overdue.gt(0) ? (
              <p className="mt-4 text-sm text-destructive">{formatMoney(t.overdue)} is overdue. Please pay or contact the Registry. <OverdueBadge days={t.worstDays} /></p>
            ) : t.onHold.gt(0) ? (
              <p className="mt-4 text-sm text-amber-800">Your studies are deferred: {formatMoney(t.onHold)} past its due date is on hold, not overdue.</p>
            ) : next ? (
              <p className="mt-4 text-sm text-muted-foreground">Next installment: {formatMoney(next.unpaid)} due {formatDate(next.dueDate)}.</p>
            ) : <p className="mt-4 text-sm text-muted-foreground">Nothing is due.</p>}
            {planRows.length > 0 && (
              <>
                <p className="mt-5 mb-2.5 text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">Installments</p>
                <ul className="grid gap-2 text-sm">
                  {planRows.map((i) => {
                    const state = i.unpaid.isZero() ? "paid" : i.isOverdue ? "overdue" : i.isOnHold ? "held" : i === firstUnpaid ? "next" : "later";
                    return (
                      <li key={i.id} className="flex items-center gap-3">
                        <span className={cn("size-2.5 shrink-0 rounded-full", { paid: "bg-band-pass", overdue: "bg-band-fail", held: "bg-amber-400", next: "bg-saffron", later: "bg-portal-soft" }[state])} aria-hidden />
                        <span className="flex-1 tabular-nums">{formatDate(i.dueDate)}</span>
                        <b className="tabular-nums">{formatMoney(i.unpaid.isZero() ? i.amount : i.unpaid)}</b>
                        <span className={cn(pill, "min-w-16 text-center", {
                          paid: "bg-[#e6f4ea] text-[#2f6b47]", overdue: "bg-destructive/10 text-destructive", held: "bg-amber-50 text-amber-800", next: "bg-saffron-tint text-[#8a5300]", later: "bg-muted text-muted-foreground",
                        }[state])}>{{ paid: "Paid", overdue: "Overdue", held: "On hold", next: "Next", later: "Later" }[state]}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <section id="assessments" className="scroll-mt-6 rounded-2xl border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">My assessments</h2>
              <Link href="/student/assessments" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">All assessments <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">Replace your upload as often as you like before the deadline. After it, work is accepted until the cut-off but marked late.</p>
            {assessments.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No assessments yet.</p> : (
              <ul className="mt-4 grid gap-3.5 sm:grid-cols-2">
                {assessmentsPage.items.map((a) => <StudentAssessmentCard key={a.id} a={a} enrolled={student.status === "ENROLLED"} />)}
              </ul>
            )}
            <Pagination info={assessmentsPage.info} path="/student" params={sp} hash="assessments" noun="assessments" />
          </section>
        </div>

        <section className="rounded-2xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">Published results</h2>
            <Link href="/student/results" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Full marksheet <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          {published.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No results have been published yet. You see a mark once the Registry publishes it.</p> : (
            <ul className="mt-4 grid gap-4">
              {published.slice(0, 5).map((r) => {
                const band = BAND[r.classification ?? ""] ?? BAND.Pass;
                return (
                  <li key={r.assessment_id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-[1_1_12rem]"><p className="truncate font-bold">{r.title}</p><p className="truncate text-[13px] text-muted-foreground">{r.module_code} · {r.module_title}</p></div>
                    <div className="h-2.5 min-w-0 flex-[2_1_14rem] overflow-hidden rounded-full bg-muted" aria-hidden><div className={cn("h-full rounded-full", band.bar)} style={{ width: `${r.mark}%` }} /></div>
                    <b className="w-9 text-right text-lg tabular-nums">{r.mark}</b>
                    {r.classification && <span className={cn("w-24 rounded-lg py-1 text-center text-xs font-bold", band.chip)}>{r.classification}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function HeroStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-[13px] text-portal-soft">{label}</dt>
      <dd className="mt-0.5 text-[1.75rem] leading-tight font-extrabold tabular-nums">{value}{sub && <span className="ml-1 text-base font-semibold text-portal-soft">{sub}</span>}</dd>
    </div>
  );
}

function CountBox({ value, unit }: { value: string; unit: string }) {
  return (
    <div className="flex h-[68px] w-16 flex-col items-center justify-center rounded-xl bg-portal text-white">
      <span className="text-[1.6rem] leading-none font-extrabold tabular-nums">{value}</span>
      <span className="text-[11px] font-bold text-portal-soft">{unit}</span>
    </div>
  );
}

/** Share of charged fees paid so far, as a saffron ring. */
