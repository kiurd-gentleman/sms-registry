import Link from "next/link";
import { ArrowRight, CircleCheck, Tag } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { OverdueBadge, StatusBadge } from "@/components/badges";
import { todayISO } from "@/lib/config";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { feesOverview, overdueReport } from "@/server/fees";

/** How late, as filters (D-126). Labels match `agingBucket()`; the darker the colour, the older the debt. */
const AGES = [
  { id: "0-30", bucket: "0–30 days", label: "Up to 30 days", tone: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200", dot: "bg-amber-500" },
  { id: "31-60", bucket: "31–60 days", label: "31 to 60 days", tone: "border-orange-300 bg-orange-50 text-orange-900 dark:bg-orange-500/10 dark:text-orange-200", dot: "bg-orange-500" },
  { id: "60plus", bucket: "60+ days", label: "Over 60 days", tone: "border-red-300 bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-200", dot: "bg-red-600" },
] as const;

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
  const age = AGES.find((a) => a.id === sp.age);
  const list = age ? overdue.students.filter((s) => s.bucket === age.bucket) : overdue.students;
  const { items: behind, info } = paginate(list, pageParam(sp.page));
  const oldest = overdue.students[0]; // sorted by days late, worst first
  const pricesHref = current ? `/staff/programmes?year=${current.year.id}` : "/staff/programmes";

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Fees" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Fees</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Who is behind on payments. To take a payment, open the student and use <span className="font-medium text-foreground">Record a payment</span>. Programme prices are on the <Link href="/staff/programmes" className="font-medium text-primary hover:underline">Programmes</Link> page.
        </p>
      </div>

      {/* ── Key figures ── */}
      <section aria-label="Summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Overdue now" value={formatMoney(overdue.total)} note="across all students" tone={totalOverdueStudents ? "bad" : "good"} href="#overdue" />
        <Stat label="Students behind" value={String(totalOverdueStudents)} note={totalOverdueStudents ? "see the list below" : "nobody is late"} tone={totalOverdueStudents ? "bad" : "good"} href="#overdue" />
        <Stat label="Longest overdue" value={oldest ? `${oldest.worst} days` : "–"} note={oldest ? oldest.full_name : "nothing late"} tone={oldest ? "bad" : "good"} href={oldest ? `/staff/students/${oldest.student_id}#fees` : "#overdue"} />
        <Stat label={`Prices for ${current?.year.label ?? "this year"}`} value={needsAction ? `${needsAction} to fix` : "All set"} note={needsAction ? `${needsAction === 1 ? "programme needs" : "programmes need"} a price or Apply →` : "open Programmes →"} tone={needsAction ? "warn" : "good"} href={pricesHref} />
      </section>

      {/* ── Who is late ── */}
      <section id="overdue" aria-labelledby="overdue-h" className="scroll-mt-6 rounded-2xl border bg-card p-5 sm:p-6">
        <div>
          <h2 id="overdue-h" className="text-lg font-bold">Students behind on payments</h2>
          <p className="text-sm text-muted-foreground">An installment counts as overdue the day after its due date if it isn&apos;t fully paid. As of {formatDate(overdue.asOf)}.</p>
        </div>

        {overdue.students.length === 0 ? (
          <div className="mt-5 flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-10 text-center">
            <CircleCheck className="size-8 text-emerald-600" aria-hidden />
            <p className="font-semibold">Nobody is behind</p>
            <p className="text-sm text-muted-foreground">Every installment due so far is paid.</p>
          </div>
        ) : (
          <>
            {/* How late: each card filters the list */}
            <nav aria-label="Filter by how late" className="mt-5 grid gap-3 sm:grid-cols-3">
              {AGES.map((a) => {
                const b = overdue.buckets.find((x) => x.bucket === a.bucket);
                const on = age?.id === a.id;
                const empty = !b?.students;
                return (
                  <Link
                    key={a.id}
                    href={on ? "/staff/fees#overdue" : `/staff/fees?age=${a.id}#overdue`}
                    aria-current={on ? "page" : undefined}
                    className={cn("rounded-xl border p-4 transition-all", empty ? "bg-muted/30 text-muted-foreground" : a.tone, on ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "hover:-translate-y-0.5 hover:shadow-sm")}
                  >
                    <p className="flex items-center gap-2 text-sm font-medium"><span className={cn("size-2 rounded-full", empty ? "bg-muted-foreground/40" : a.dot)} aria-hidden />{a.label}</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{formatMoney(b?.amount ?? 0)}</p>
                    <p className="text-xs opacity-80">{b?.students ?? 0} {b?.students === 1 ? "student" : "students"}{on ? " · showing only these" : ""}</p>
                  </Link>
                );
              })}
            </nav>
            {age && (
              <p className="mt-3 text-sm text-muted-foreground">
                Showing students {age.label.toLowerCase()} late. <Link href="/staff/fees#overdue" className="font-medium text-primary hover:underline">Show everyone</Link>
              </p>
            )}

            <ul className="mt-5 divide-y overflow-hidden rounded-xl border">
              {behind.map((s) => {
                const initials = s.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
                const dot = AGES.find((a) => a.bucket === s.bucket)?.dot;
                return (
                  <li key={s.student_id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_9.5rem] sm:items-center sm:gap-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-registry-tint text-sm font-bold text-primary" aria-hidden>
                        {initials}
                        <span className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card", dot)} />
                      </span>
                      <div className="min-w-0">
                        <Link href={`/staff/students/${s.student_id}`} className="font-semibold hover:underline">{s.full_name}</Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="tabular-nums">{s.student_number} · {s.programme}</span>
                          {s.status !== "ENROLLED" && <StatusBadge status={s.status} />}
                        </div>
                      </div>
                    </div>
                    <div className="text-sm">
                      <OverdueBadge days={s.worst} />
                      <p className="mt-1 text-xs text-muted-foreground">since {formatDate(s.oldest_due)}</p>
                    </div>
                    <p className="text-lg font-bold tabular-nums sm:text-right">{formatMoney(s.overdue)}</p>
                    <Link href={`/staff/students/${s.student_id}#fees`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold whitespace-nowrap text-primary-foreground transition-colors hover:bg-registry-deep">
                      Take payment<ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4"><Pagination info={info} path="/staff/fees" params={sp} hash="overdue" noun="students" /></div>
          </>
        )}
      </section>

      {needsAction > 0 && (
        <Link href={pricesHref} className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 transition-colors hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200">
          <Tag className="size-5 shrink-0" aria-hidden />
          <span className="flex-1"><span className="font-semibold">{needsAction} {needsAction === 1 ? "programme needs" : "programmes need"} attention for {current?.year.label}:</span> no price yet, or a new price not applied to its students.</span>
          <span className="font-semibold whitespace-nowrap">Open Programmes →</span>
        </Link>
      )}
    </div>
  );
}

function Stat({ label, value, note, tone, href }: { label: string; value: string; note: string; tone?: "good" | "bad" | "warn"; href: string }) {
  return (
    <a href={href} className="rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 sm:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "bad" && "text-destructive", tone === "warn" && "text-amber-700 dark:text-amber-400", tone === "good" && "text-emerald-700 dark:text-emerald-400")}>{value}</p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{note}</p>
    </a>
  );
}
