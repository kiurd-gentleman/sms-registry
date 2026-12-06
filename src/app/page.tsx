import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { demoMode } from "@/lib/demo";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { landingRecord } from "@/server/landing";

export const metadata: Metadata = { title: { absolute: "SMS Registry: enrolment to results" } };

const btn = {
  primary: "inline-flex h-12 items-center justify-center rounded-lg bg-registry px-6 text-[15px] font-semibold text-white transition-colors hover:bg-registry-deep",
  outline: "inline-flex h-12 items-center justify-center rounded-lg border border-input bg-white px-6 text-[15px] font-semibold text-ink transition-colors hover:bg-muted",
};

const STAGES = [
  {
    name: "Enrol",
    rule: "A student number is issued once, never twice.",
    detail: "Numbers are reserved in a single database step, so two officers enrolling at the same moment can't collide. A one-time password is issued for the student portal.",
  },
  {
    name: "Bill",
    rule: "Balances are worked out, never typed in.",
    detail: "The programme fee is split into installments and payments clear the oldest first. A wrong payment is reversed, never deleted.",
  },
  {
    name: "Submit",
    rule: "The deadline decides what an upload can do.",
    detail: "Resubmit freely before the deadline. After it, late work is accepted and flagged. Files are checked by their content, not their name.",
  },
  {
    name: "Publish",
    rule: "A student sees a mark only once it's published.",
    detail: "Changing a published mark needs a reason on the record. Publishing to a student with overdue fees asks staff to confirm.",
  },
];

const BANDS = [
  { name: "Fail", range: "0–39", share: 40, color: "bg-[#e0625a]" },
  { name: "Pass", range: "40–59", share: 20, color: "bg-[#7fb08f]" },
  { name: "Merit", range: "60–69", share: 10, color: "bg-[#4fa3b0]" },
  { name: "Distinction", range: "70–100", share: 30, color: "bg-[#6e94ff]" },
];

/** Landing page, direction A (D-055): white, navy ink, one blue. */
export default async function Landing() {
  // A real student's record is only shown publicly in demo mode (fictional seed data). See D-048.
  const rec = demoMode() ? await landingRecord() : null;

  return (
    <div className="flex flex-1 flex-col bg-white">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Brand />
          <nav className="flex items-center gap-7 text-sm font-medium">
            <a href="#how-it-works" className="hidden rounded-sm text-muted-foreground hover:text-ink sm:inline">How it works</a>
            <a href="#grading" className="hidden rounded-sm text-muted-foreground hover:text-ink sm:inline">Grading</a>
            <Link href="/login" className="inline-flex h-10 items-center rounded-lg bg-registry px-4 font-semibold text-white transition-colors hover:bg-registry-deep">Sign in</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-[linear-gradient(#f5f8fe,#ffffff)]">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-8 lg:grid-cols-[1fr_minmax(0,29rem)] lg:pt-20">
            <div className="max-w-xl">
              <p className="inline-flex rounded-full bg-registry-tint px-3 py-1.5 text-[13px] font-semibold text-registry">Student records for the Registry office</p>
              <h1 className="mt-5 text-[2.5rem] leading-[1.06] font-extrabold tracking-[-0.03em] text-ink sm:text-[3.25rem]">
                Enrolment, fees and results in one student record.
              </h1>
              <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
                Registry staff enrol students, set fee plans and publish marks. Students see what they owe, hand in coursework and read their results.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/login" className={btn.primary}>Sign in</Link>
                <a href="#how-it-works" className={btn.outline}>See how it works</a>
              </div>
              <ul className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">
                {["Rules checked on the server", "Separate staff and student access"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="size-[18px] text-ok" strokeWidth={2.6} aria-hidden />{t}</li>
                ))}
              </ul>
            </div>

            {rec ? <RecordCard rec={rec} /> : <EntryCard />}
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-4 mx-auto max-w-6xl px-4 py-20 sm:px-8">
          <h2 className="text-3xl font-bold tracking-tight text-ink">How a student moves through the Registry</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">Four steps, each one a screen. Every rule below is enforced by the server and the database, not just the form.</p>
          <ol className="mt-12 grid gap-x-8 gap-y-10 border-t-2 border-ink sm:grid-cols-2 lg:grid-cols-4">
            {STAGES.map((s, i) => (
              <li key={s.name} className="pt-6">
                <p className="text-sm font-bold text-registry tabular-nums">Step {i + 1}</p>
                <h3 className="mt-1.5 text-lg font-bold text-ink">{s.name}</h3>
                <p className="mt-2 font-semibold leading-snug">{s.rule}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="grading" className="scroll-mt-4 bg-ink text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-8 lg:grid-cols-[minmax(0,22rem)_1fr]">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">One grading scale, applied the same way everywhere</h2>
              <p className="mt-4 leading-relaxed text-[#b7c2d3]">A mark from 0 to 100 becomes a band. The database works it out, so the gradebook, the transcript and the student view always agree.</p>
            </div>
            <div>
              <div className="flex h-3.5 overflow-hidden rounded-full">
                {BANDS.map((b) => <div key={b.name} className={b.color} style={{ width: `${b.share}%` }} />)}
              </div>
              <div className="mt-3 flex text-sm">
                {BANDS.map((b) => (
                  <div key={b.name} style={{ width: `${b.share}%` }} className="min-w-0 pr-2">
                    <p className="truncate font-bold">{b.name}</p>
                    <p className="text-[#b7c2d3] tabular-nums">{b.range}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="sign-in" aria-label="Sign in" className="scroll-mt-4 mx-auto max-w-6xl px-4 py-20 sm:px-8">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border p-8">
              <h2 className="text-xl font-bold text-ink">Registry staff</h2>
              <p className="mt-2 mb-6 leading-relaxed text-muted-foreground">Enrol students, take payments and see who is overdue, set deadlines and publish marks.</p>
              <Link href="/login" className="inline-flex h-11 items-center rounded-lg bg-registry px-5 text-[15px] font-semibold text-white transition-colors hover:bg-registry-deep">Sign in to the Registry</Link>
            </div>
            <div className="rounded-2xl border bg-canvas p-8">
              <h2 className="text-xl font-bold text-ink">Students</h2>
              <p className="mt-2 mb-6 leading-relaxed text-muted-foreground">Check what you owe and when, upload coursework before the deadline and read your results.</p>
              <Link href="/login" className="inline-flex h-11 items-center rounded-lg bg-portal px-5 text-[15px] font-semibold text-white transition-colors hover:bg-portal-deep">Sign in to your portal</Link>
            </div>
          </div>
          <p className="mt-5 text-sm text-muted-foreground">Both use the same sign-in. Your email decides which panel opens.</p>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground sm:px-8">
          <p>Built for the PEN Global technical assessment with Next.js, PostgreSQL and Prisma.</p>
          <p>Demo data is fictional and reset by <code className="text-ink">npm run db:seed</code>.</p>
        </div>
      </footer>
    </div>
  );
}

type Rec = NonNullable<Awaited<ReturnType<typeof landingRecord>>>;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** A student record drawn from live data: fee totals, installments and the top published mark. */
function RecordCard({ rec }: { rec: Rec }) {
  const { student, totals, current, result } = rec;
  const installments = (current?.installments ?? []).filter((i) => !i.cancelledAt);
  const shown = installments.slice(0, 4);

  return (
    <figure className="overflow-hidden rounded-2xl border bg-white shadow-[0_24px_48px_-24px_rgba(15,27,45,0.28)]">
      <div className="flex items-center justify-between gap-3 border-b px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-registry-tint text-sm font-bold text-registry" aria-hidden>{initials(student.fullName)}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{student.fullName}</p>
            <p className="truncate text-[13px] text-muted-foreground tabular-nums">{student.studentNumber} · {student.programme.name}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#e7f5ee] px-2.5 py-1 text-xs font-semibold capitalize text-ok">{student.status.toLowerCase()}</span>
      </div>

      <dl className="grid grid-cols-3 border-b">
        <Figure label="Fees charged" value={formatMoney(totals.due)} />
        <Figure label="Paid" value={formatMoney(totals.paid)} className="border-l text-ok" />
        <Figure
          label={totals.overdue.gt(0) ? "Overdue" : totals.balance.isNegative() ? "In credit" : "Balance"}
          value={formatMoney(totals.overdue.gt(0) ? totals.overdue : totals.balance.abs())}
          className={cn("border-l", totals.overdue.gt(0) && "text-band-fail")}
        />
      </dl>

      {shown.length > 0 && (
        <div className="px-6 py-4">
          <p className="text-[13px] font-semibold text-muted-foreground">Installments</p>
          <ul className="mt-2.5 grid gap-2 text-sm">
            {shown.map((i, n) => (
              <li key={i.id} className="flex justify-between gap-3">
                <span className="tabular-nums">{n + 1} of {installments.length} · due {formatDate(i.dueDate)}</span>
                {i.unpaid.isZero()
                  ? <span className="font-semibold text-ok">Paid</span>
                  : <span className={cn("font-semibold tabular-nums", i.isOverdue ? "text-band-fail" : "text-warn")}>{formatMoney(i.unpaid)} {i.isOverdue ? "overdue" : "due"}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result?.mark != null && (
        <div className="flex items-center justify-between gap-3 border-t bg-[#f7f9fc] px-6 py-4">
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">{result.module_code} · {result.title.replace(/^Coursework \d+:\s*/, "")}</p>
            <p className="mt-0.5 font-semibold tabular-nums">{result.mark} / 100</p>
          </div>
          {result.classification && <span className="shrink-0 rounded-md bg-registry px-3 py-1.5 text-[13px] font-bold text-white">{result.classification}</span>}
        </div>
      )}
      <figcaption className="border-t px-6 py-2.5 text-xs text-muted-foreground">Sample record from the demo data, read live from the database.</figcaption>
    </figure>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("min-w-0 px-6 py-4", className)}>
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 truncate text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** Shown when demo mode is off: no student data on a public page, just the two ways in. */
function EntryCard() {
  return (
    <div className="grid gap-3">
      <Link href="/login" className="rounded-2xl bg-registry p-7 text-white transition-colors hover:bg-registry-deep">
        <p className="text-sm text-white/75">Registry staff</p>
        <p className="mt-1 text-xl font-bold">Sign in to the Registry</p>
      </Link>
      <Link href="/login" className="rounded-2xl bg-portal p-7 text-white transition-colors hover:bg-portal-deep">
        <p className="text-sm text-white/75">Students</p>
        <p className="mt-1 text-xl font-bold">Sign in to your portal</p>
      </Link>
    </div>
  );
}
