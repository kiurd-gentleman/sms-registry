import { FilterForm } from "@/components/pending-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import Link from "next/link";
import { ArrowRight, Plus, SearchIcon } from "lucide-react";
import { formatDuration, formatMoney } from "@/lib/format";
import { appConfig } from "@/lib/config";
import { cn } from "@/lib/utils";
import { registryDashboard } from "@/server/dashboard";

/** Server component: rendered once per request, so reading the clock here is fine. */
const nowMs = () => Date.now();
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const dayMonth = (d: Date | string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(appConfig.locale, { ...opts, timeZone: "UTC" }).format(new Date(d));

/** Overdue age buckets (labels from overdueReport): amber → red → deep red as they age. */
const BUCKET_TONE = ["bg-saffron", "bg-[#e0625a]", "bg-band-fail"];
const AGE_PILL = (days: number) =>
  days > 60 ? "bg-band-fail text-white" : days > 30 ? "bg-[#fde7e5] text-band-fail" : "bg-[#fff1dc] text-[#9a3412]";

/** Today (D-103 look): greeting + quick search/enrol, four tiles, overdue by age, deadlines with progress, late work. */
export default async function TodayPage(props: PageProps<"/staff">) {
  const sp = await props.searchParams;
  const d = await registryDashboard();
  const overduePage = paginate(d.overdue.students, pageParam(sp.page));
  const totalStudents = Object.values(d.counts).reduce((a, b) => a + b, 0);
  const hour = new Date().getUTCHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const bucketTotal = d.overdue.buckets.reduce((a, b) => a + Number(b.amount.toString()), 0);
  const oldestLate = d.lateUngraded[0];
  const statusSplit = [
    { key: "ENROLLED", label: "enrolled", tone: "bg-registry" },
    { key: "DEFERRED", label: "deferred", tone: "bg-saffron" },
    { key: "WITHDRAWN", label: "withdrawn", tone: "bg-[#94a3b8]" },
    { key: "COMPLETED", label: "completed", tone: "bg-band-pass" },
  ] as const;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs items={[{ label: "Home" }]} />
          <p className="text-[13px] text-muted-foreground">{dayMonth(d.overdue.asOf, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <h1 className="mt-1 text-[1.75rem] font-extrabold tracking-tight text-ink sm:text-[2rem]">{greeting}. Here&apos;s today.</h1>
        </div>
        <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
          <FilterForm action="/staff/students" role="search" className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" name="q" placeholder="Find a student or Student ID" aria-label="Find a student" className="h-11 w-full rounded-xl border border-input bg-white pr-3 pl-10 text-sm" />
          </FilterForm>
          <Link href="/staff/students/new" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-registry px-4 text-sm font-bold text-white transition-colors hover:bg-registry-deep">
            <Plus className="size-4" aria-hidden />Enrol a student
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="#overdue" className="rounded-2xl bg-navy p-5 text-white transition-transform hover:-translate-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] text-mist">Overdue fees</p>
            {d.overdue.students.length > 0 && <span className="rounded-full bg-[#e0625a]/20 px-2 py-0.5 text-xs font-bold text-[#ff9b93]">Act now</span>}
          </div>
          <p className="mt-2 text-[2rem] leading-tight font-extrabold tracking-tight tabular-nums">{formatMoney(d.overdue.total)}</p>
          <p className="mt-1 text-[13px] text-mist">{d.overdue.students.length} {d.overdue.students.length === 1 ? "student" : "students"} behind</p>
        </Link>
        <Tile href="#late" title="Late work to grade" value={String(d.lateUngraded.length)}
          note={oldestLate ? `Oldest handed in ${formatDuration(nowMs() - new Date(oldestLate.last_submitted_at).getTime())} ago` : "Nothing late waiting"}
          noteClass={oldestLate ? "font-semibold text-[#9a3412]" : undefined} />
        <Tile href="/staff/results" title="Results ready to publish" value={String(d.readyToPublish.grades)} note={`for ${d.readyToPublish.students} ${d.readyToPublish.students === 1 ? "student" : "students"}`} />
        <Link href="/staff/students" className="rounded-2xl border bg-card p-5 transition-colors hover:border-registry/40">
          <p className="text-[13px] text-muted-foreground">Students</p>
          <p className="mt-2 text-[2rem] leading-tight font-extrabold tabular-nums text-ink">{totalStudents}</p>
          {totalStudents > 0 && (
            <div className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {statusSplit.map((s) => d.counts[s.key] > 0 && <div key={s.key} className={s.tone} style={{ flex: d.counts[s.key] }} />)}
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{statusSplit.map((s) => `${d.counts[s.key]} ${s.label}`).join(" · ")}</p>
        </Link>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section id="overdue" className="scroll-mt-6 overflow-hidden rounded-2xl border bg-card">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6">
            <div>
              <h2 className="text-lg font-extrabold text-ink">Overdue balances</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">An installment is overdue once its due date passes unpaid. Payments clear the oldest first.</p>
            </div>
            <Link href="/staff/fees" className="inline-flex items-center gap-1 text-sm font-bold text-registry hover:underline">Open Fees <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          <div className="px-5 py-5 sm:px-6">
            <div className="flex h-3 gap-[3px] overflow-hidden rounded-full bg-muted" aria-hidden>
              {bucketTotal > 0 && d.overdue.buckets.map((b, i) => Number(b.amount.toString()) > 0 && <div key={b.bucket} className={BUCKET_TONE[i]} style={{ flex: Number(b.amount.toString()) }} />)}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {d.overdue.buckets.map((b, i) => (
                <div key={b.bucket} className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={cn("size-2 shrink-0 rounded-[3px]", BUCKET_TONE[i])} aria-hidden />{b.bucket}</p>
                  <p className="mt-0.5 truncate font-extrabold tabular-nums">{formatMoney(b.amount)} <span className="text-[13px] font-medium text-muted-foreground">· {b.students}</span></p>
                </div>
              ))}
            </div>
          </div>
          {d.overdue.students.length === 0 ? (
            <p className="border-t px-6 py-5 text-sm text-muted-foreground">No overdue balances. Everyone is up to date.</p>
          ) : (
            <ul className="border-t">
              {overduePage.items.map((s) => (
                <li key={s.student_id} className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0 sm:px-6">
                  <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-registry-tint text-xs font-bold text-registry sm:flex" aria-hidden>{initials(s.full_name)}</span>
                  <div className="min-w-0 flex-1">
                    <Link className="block truncate font-bold hover:underline" href={`/staff/students/${s.student_id}`}>{s.full_name}</Link>
                    <p className="truncate text-xs text-muted-foreground tabular-nums">{s.student_number} · {s.programme} · oldest due {dayMonth(s.oldest_due, { day: "numeric", month: "short" })}</p>
                  </div>
                  <span className={cn("hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap md:inline", AGE_PILL(s.worst))}>{s.worst} {s.worst === 1 ? "day" : "days"}</span>
                  <span className="w-24 shrink-0 text-right font-extrabold tabular-nums">{formatMoney(s.overdue)}</span>
                  <Link href={`/staff/students/${s.student_id}#fees`} className="hidden h-9 shrink-0 items-center rounded-lg border px-3 text-[13px] font-bold transition-colors hover:bg-muted sm:inline-flex">Take payment</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="px-5 sm:px-6"><Pagination info={overduePage.info} path="/staff" params={sp} hash="overdue" noun="students" /></div>
        </section>

        <div className="grid gap-6">
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="text-lg font-extrabold text-ink">Deadlines · next 14 days</h2>
            {d.upcoming.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No deadlines coming up.</p> : (
              <ul className="mt-4 grid gap-4">
                {d.upcoming.map((a, i) => {
                  const pct = a.expected > 0 ? Math.min(100, Math.round((a._count.submissions / a.expected) * 100)) : 0;
                  return (
                    <li key={a.id} className="flex items-center gap-3.5">
                      <div className={cn("flex h-14 w-[52px] shrink-0 flex-col items-center justify-center rounded-xl", i === 0 ? "bg-[#fff1dc] text-[#9a3412]" : "bg-registry-tint text-registry")}>
                        <span className="text-[11px] font-bold uppercase">{dayMonth(a.deadline, { month: "short" })}</span>
                        <span className="text-xl leading-none font-extrabold">{dayMonth(a.deadline, { day: "numeric" })}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link href={`/staff/assessments/${a.id}`} className="block truncate text-sm font-bold hover:underline">{a.title}</Link>
                        <p className="mt-0.5 mb-1.5 truncate text-xs text-muted-foreground">{a.module.code} · {a.module.title}</p>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-registry" style={{ width: `${pct}%` }} /></div>
                      </div>
                      <span className="shrink-0 text-xs font-bold whitespace-nowrap text-[#4a5a72] tabular-nums">{a._count.submissions} of {a.expected}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section id="late" className="scroll-mt-6 rounded-2xl border border-[#f6ddb2] bg-[#fff7eb] p-5 sm:p-6">
            <h2 className="text-lg font-extrabold text-ink">Late work waiting for a mark</h2>
            <p className="mt-1 text-[13px] text-[#7a4a12]">Accepted, but flagged so markers can apply the late policy.</p>
            {d.lateUngraded.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing late waiting.</p> : (
              <ul className="mt-3.5 grid gap-2.5">
                {d.lateUngraded.map((l) => (
                  <li key={l.submission_id} className="flex items-center gap-3 rounded-xl bg-white px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{l.full_name}</p>
                      <p className="truncate text-xs text-muted-foreground">{l.title} · late by {formatDuration(new Date(l.last_submitted_at).getTime() - new Date(l.deadline).getTime())}</p>
                    </div>
                    <Link href={`/staff/assessments/${l.assessment_id}`} className="shrink-0 text-[13px] font-bold text-registry hover:underline">Grade</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Tile({ title, value, note, href, noteClass }: { title: string; value: string; note: string; href: string; noteClass?: string }) {
  return (
    <Link href={href} className="rounded-2xl border bg-card p-5 transition-colors hover:border-registry/40">
      <p className="text-[13px] text-muted-foreground">{title}</p>
      <p className="mt-2 text-[2rem] leading-tight font-extrabold tabular-nums text-ink">{value}</p>
      <p className={cn("mt-1 text-[13px] text-muted-foreground", noteClass)}>{note}</p>
    </Link>
  );
}
