import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Calculator, CalendarClock, Check, GraduationCap, IdCard, LayoutGrid } from "lucide-react";
import { Brand } from "@/components/brand";
import { GradeTry } from "@/components/grade-try";
import { LandingNav } from "@/components/landing-nav";
import { HeroBackdrop } from "@/components/hero-backdrop";
import { demoMode } from "@/lib/demo";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { landingRecord } from "@/server/landing";

/** One menu for the hero header and the sticky bar (D-114), so both always list the same items in the same order. */
const MENU = [
  { id: "how-it-works", label: "How it works" },
  { id: "doors", label: "Staff & students" },
  { id: "grading", label: "Grading" },
];

export const metadata: Metadata = { title: { absolute: "SMS Registry: enrolment to results" } };

const STAGES = [
  {
    name: "Enrol",
    rule: "A student number is issued once, never twice.",
    detail: "Reserved in a single database step, so two officers enrolling at the same moment can't collide. A one-time portal password is issued.",
  },
  {
    name: "Bill",
    rule: "Balances are worked out, never typed in.",
    detail: "The programme fee splits into installments and payments clear the oldest first. A wrong payment is reversed, never deleted.",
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

const RULES = [
  ["One number per student", "Issued once, never twice."],
  ["Balances are worked out", "Never typed in by hand."],
  ["Deadlines decide uploads", "Late work accepted and flagged."],
  ["Marks shown when published", "Changes need a reason."],
];

const RULE_ICONS = [IdCard, Calculator, CalendarClock, BadgeCheck];

const tick = <Check className="size-[18px] shrink-0 text-[#4ade80]" strokeWidth={2.6} aria-hidden />;

/** Landing page (D-103): navy hero with grid texture + live record card, rules strip, two doors, steps, grade scale, CTA. */
export default async function Landing() {
  // A real student's record is only shown publicly in demo mode (fictional seed data). See D-048.
  const rec = demoMode() ? await landingRecord() : null;

  return (
    <div className="flex flex-1 flex-col bg-white">
      <LandingNav sections={MENU} />
      <section className="hero-grid relative isolate overflow-hidden bg-navy text-white lg:flex lg:min-h-svh lg:flex-col">
        <HeroBackdrop />
        <header className="relative mx-auto flex w-full max-w-[92rem] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8 xl:px-12">
          <Brand tone="light" />
          <nav className="flex items-center gap-7 text-sm font-medium">
            {MENU.map((m) => <a key={m.id} href={`#${m.id}`} className="hidden rounded-sm text-mist hover:text-white md:inline">{m.label}</a>)}
            <Link href="/login" className="inline-flex h-11 items-center rounded-xl bg-white px-5 font-bold text-navy transition-colors hover:bg-[#e9effd]">Sign in</Link>
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-[92rem] grid-cols-[minmax(0,1fr)] items-center gap-14 px-4 pt-10 pb-24 sm:px-8 xl:px-12 lg:w-full lg:flex-1 lg:grid-cols-[1fr_minmax(0,34rem)] lg:content-center lg:py-[clamp(1rem,4svh,3rem)] xl:gap-20">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-sky/15 px-3 py-1.5 text-[13px] font-semibold text-[#afc3ff]">
              <span className="size-[7px] rounded-full bg-[#4ade80]" aria-hidden />Student records for the Registry office
            </p>
            <h1 className="mt-6 text-[2.75rem] leading-[1.02] font-extrabold tracking-[-0.035em] sm:text-[3.5rem] lg:mt-[clamp(0.75rem,2.6svh,1.5rem)] lg:text-[clamp(2.6rem,min(6.4svh,4.2vw),4rem)]">
              Every student record, <span className="text-sky">from enrolment to results.</span>
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-mist lg:mt-[clamp(0.75rem,2.6svh,1.5rem)]">
              Staff enrol students, set fee plans and publish marks. Students see what they owe, hand in coursework and read their results. One database, the same rules for everyone.
            </p>
            <div className="mt-9 flex flex-wrap gap-3 lg:mt-[clamp(1rem,3.6svh,2.25rem)]">
              <Link href="/login" className="inline-flex h-[52px] items-center gap-2.5 rounded-xl bg-registry px-6 text-[15px] font-bold text-white transition-colors hover:bg-registry-deep">
                Sign in to the Registry <ArrowRight className="size-4" strokeWidth={2.4} aria-hidden />
              </Link>
              <a href="#how-it-works" className="inline-flex h-[52px] items-center rounded-xl border border-white/25 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10">See how it works</a>
            </div>
            <ul className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-mist lg:mt-[clamp(1rem,4svh,2.5rem)]">
              {["Rules checked on the server", "Separate staff and student access", "Every change on the record"].map((t) => (
                <li key={t} className="flex items-center gap-2">{tick}{t}</li>
              ))}
            </ul>
          </div>

          {rec ? <RecordCard rec={rec} /> : <EntryCard />}
        </div>
      </section>

      {/* D-133: the four core rules on a Registry Tint band, so the strip reads as its own section between the navy hero and the white page. */}
      <section aria-label="Core rules" className="border-y border-[#dbe5fb] bg-registry-tint">
        <ul className="mx-auto grid max-w-[92rem] gap-x-8 gap-y-6 px-4 py-8 sm:grid-cols-2 sm:px-8 xl:px-12 lg:grid-cols-4 lg:gap-0">
          {RULES.map(([title, sub], i) => {
            const Icon = RULE_ICONS[i]!;
            return (
              <li key={title} className={cn("flex items-start gap-3.5", i > 0 && "lg:border-l lg:border-[#d3def8] lg:pl-8", i < RULES.length - 1 && "lg:pr-8")}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-white text-registry shadow-[0_0_0_1px_rgba(36,87,214,0.12)]"><Icon className="size-5" strokeWidth={2} aria-hidden /></span>
                <span><span className="block text-[15px] font-extrabold text-ink">{title}</span><span className="mt-1 block text-sm text-[#4a5a72]">{sub}</span></span>
              </li>
            );
          })}
        </ul>
      </section>

      <main className="flex-1">
        <section id="doors" className="scroll-mt-16 mx-auto max-w-[92rem] px-4 pt-24 pb-10 sm:px-8 xl:px-12">
          <p className="text-[13px] font-bold tracking-[0.08em] text-registry uppercase">Two doors, one record</p>
          <h2 className="mt-2.5 max-w-2xl text-3xl font-extrabold tracking-tight text-ink sm:text-[2.5rem] sm:leading-[1.1]">The Registry runs it. Students live in it.</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-5 rounded-3xl border border-[#e1e8f5] bg-[#f3f6fc] p-8">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-registry text-white"><LayoutGrid className="size-[22px]" aria-hidden /></span>
                <h3 className="text-[22px] font-extrabold text-ink">Staff panel</h3>
              </div>
              <p className="leading-relaxed text-[#4a5a72]">See what needs attention today: overdue fees by age, late work to grade, results ready to publish. Enrol, bill and grade from one place.</p>
              <ul className="grid gap-2 text-sm text-[#4a5a72]">
                {["Overdue balances grouped by age", "Gradebook with late flags", "Publish or withhold results"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="size-4 text-registry" strokeWidth={2.6} aria-hidden />{t}</li>
                ))}
              </ul>
              <Link href="/login" className="mt-auto inline-flex h-12 w-fit items-center rounded-xl bg-navy px-5 text-sm font-bold text-white transition-colors hover:bg-navy-3">Staff sign in</Link>
            </div>
            <div className="flex flex-col gap-5 rounded-3xl bg-portal p-8 text-white">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-saffron text-[#2a1a00]"><GraduationCap className="size-[22px]" aria-hidden /></span>
                <h3 className="font-portal text-[22px] font-extrabold">Student portal</h3>
              </div>
              <p className="leading-relaxed text-[#cfcbf2]">What you owe and when, every deadline at a glance, coursework uploads and published results, in one calm screen.</p>
              <ul className="grid gap-2 text-sm text-[#cfcbf2]">
                {["Fees ring and installment dates", "Countdown to the next deadline", "Marks the moment they're published"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="size-4 text-saffron" strokeWidth={2.6} aria-hidden />{t}</li>
                ))}
              </ul>
              <Link href="/login" className="mt-auto inline-flex h-12 w-fit items-center rounded-xl bg-saffron px-5 text-sm font-bold text-[#2a1a00] transition-colors hover:bg-[#f5b95c]">Student sign in</Link>
            </div>
          </div>
          <p className="mt-5 text-sm text-muted-foreground">Both use the same sign-in. Your email decides which panel opens.</p>
        </section>

        <section id="how-it-works" className="scroll-mt-16 mx-auto max-w-[92rem] px-4 pt-16 pb-24 sm:px-8 xl:px-12">
          <p className="text-[13px] font-bold tracking-[0.08em] text-registry uppercase">How it works</p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-ink sm:text-[2.5rem] sm:leading-[1.1]">Four steps. Every rule enforced by the server.</h2>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STAGES.map((s, i) => (
              <li key={s.name} className="rounded-2xl border bg-white p-6 transition-shadow hover:shadow-[0_16px_40px_-24px_rgba(11,20,36,0.35)]">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-navy font-extrabold text-white tabular-nums">{i + 1}</span>
                  <h3 className="text-xl font-extrabold text-ink">{s.name}</h3>
                </div>
                <p className="mt-4 leading-snug font-bold">{s.rule}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="grading" className="scroll-mt-16 bg-navy text-white">
          <div className="mx-auto max-w-[92rem] px-4 py-20 sm:px-8 xl:px-12"><GradeTry /></div>
        </section>

        <section id="sign-in" aria-label="Sign in" className="scroll-mt-16 mx-auto max-w-[92rem] px-4 py-20 sm:px-8 xl:px-12">
          <div className="flex flex-wrap items-center justify-between gap-7 rounded-[28px] bg-registry px-8 py-12 text-white sm:px-14">
            <div className="max-w-xl">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ready when the term starts.</h2>
              <p className="mt-3 text-[17px] leading-relaxed text-[#dce5fb]">One sign-in for staff and students. The system works out which panel you belong in.</p>
            </div>
            <Link href="/login" className="inline-flex h-[54px] items-center rounded-xl bg-white px-7 text-[15px] font-extrabold text-navy transition-colors hover:bg-[#e9effd]">Sign in</Link>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-[92rem] flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground sm:px-8 xl:px-12">
          <p>Built for the PEN Global technical assessment with Next.js, PostgreSQL and Prisma.</p>
          <p>Times in UTC · Demo data is fictional and reset by <code className="text-ink">npm run db:seed</code>.</p>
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
    <div className="relative pt-5 pb-12 text-ink">
    <figure className="overflow-hidden rounded-[20px] bg-white shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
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
      {/* D-103: floating notes state rules the card illustrates (no invented events). */}
      <div className="absolute bottom-0 left-2 flex items-center gap-3 rounded-2xl border border-white/10 bg-navy-2 px-4 py-3 text-white shadow-[0_18px_40px_rgba(0,0,0,0.4)] sm:-left-8">
        <span className="flex size-8 items-center justify-center rounded-lg bg-[#4ade80]/15"><Check className="size-4 text-[#4ade80]" strokeWidth={2.6} aria-hidden /></span>
        <div className="leading-tight"><p className="text-sm font-bold">Payments clear the oldest first</p><p className="mt-0.5 text-xs text-mist">Balance worked out by the database</p></div>
      </div>
      <span className="absolute top-0 right-2 rounded-xl bg-saffron px-3.5 py-2 text-[13px] font-bold text-[#2a1a00] shadow-[0_14px_30px_rgba(0,0,0,0.35)] sm:-right-5">Live demo record</span>
    </div>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("min-w-0 px-3 py-4 sm:px-6", className)}>
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 truncate text-[15px] font-bold tabular-nums sm:text-lg">{value}</dd>
    </div>
  );
}

/** Shown when demo mode is off: no student data on a public page, just the two ways in. */
function EntryCard() {
  return (
    <div className="grid gap-3">
      <Link href="/login" className="rounded-2xl bg-registry p-7 text-white shadow-[0_24px_60px_rgba(0,0,0,0.35)] transition-colors hover:bg-registry-deep">
        <p className="text-sm text-white/75">Registry staff</p>
        <p className="mt-1 text-xl font-bold">Sign in to the Registry</p>
      </Link>
      <Link href="/login" className="rounded-2xl border border-white/10 bg-portal p-7 text-white shadow-[0_24px_60px_rgba(0,0,0,0.35)] transition-colors hover:bg-portal-deep">
        <p className="text-sm text-white/75">Students</p>
        <p className="mt-1 text-xl font-bold">Sign in to your portal</p>
      </Link>
    </div>
  );
}
