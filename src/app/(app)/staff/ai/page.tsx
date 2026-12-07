import Link from "next/link";
import { pageStaff } from "@/lib/session";
import { aiStatus } from "@/server/ai/connection";
import { homeStats, listDecisions, listTasks } from "@/server/ai/queries";
import { AskBox } from "@/components/agentic/ask-box";
import { AgentChip, Page, StatusDot, TopBar, card, timeOf } from "@/components/agentic/bits";
import { DecisionCard } from "@/components/agentic/decision-card";
import { toDecisionView } from "@/components/agentic/decision-view";
import { LiveRefresh } from "@/components/agentic/live-refresh";
import { STATE_META } from "@/components/agentic/meta";

const EXAMPLES = [
  { area: "Fees", q: "Who is more than 30 days late on fees?" },
  { area: "Coursework", q: "Which late submissions aren't graded yet?" },
  { area: "Results", q: "Which results are graded but not published?" },
  { area: "Students", q: "Who is deferred this year, and why?" },
];

const WHO = [
  { agent: "students", checks: "Who is enrolled, on what, and their status", suggests: "Status changes" },
  { agent: "fees", checks: "What students owe, paid and are late on", suggests: "Recording a payment" },
  { agent: "assessments", checks: "Deadlines, hand-ins and late work", suggests: "Nothing. Looks only" },
  { agent: "results", checks: "Grades and what students can see", suggests: "Publishing or withholding results" },
];

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: process.env.APP_TIMEZONE ?? "Europe/London" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function AgenticHome() {
  const staff = await pageStaff();
  const status = await aiStatus();
  const [stats, waiting, tasks] = await Promise.all([homeStats(staff.id), listDecisions("waiting"), listTasks(staff.id, { take: 8 })]);
  const working = tasks.filter((t) => t.state === "working");
  const recent = tasks.filter((t) => t.state !== "working").slice(0, 5);

  return (
    <>
      <TopBar trail={[{ label: "AI assistant" }]} />
      <LiveRefresh active={working.length > 0} />
      <Page wide>
        <section className="flex flex-col gap-4 pt-2">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-primary">{greeting()}. What do you need?</h1>
            <p className="mt-1 text-ag-muted">Ask about students, fees, coursework or results. The agents look it up for you. <strong className="font-medium text-ag-text">Nothing in the registry changes unless you approve it.</strong></p>
          </div>
          <AskBox enabled={status.enabled} disabledWhy={status.enabled ? undefined : status.why} examples={EXAMPLES} />
        </section>

        <ol className="grid gap-3 sm:grid-cols-3" aria-label="How it works">
          {[["1", "You ask", "In plain words, like asking a colleague."], ["2", "Agents look it up", "Each one checks its own part of the registry."], ["3", "You decide", "Any change waits for your approval."]].map(([n, t, d]) => (
            <li key={n} className="flex gap-3 rounded-xl border border-ag-line px-4 py-3">
              <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ag-sunken text-[13px] font-semibold">{n}</span>
              <div><div className="font-medium">{t}</div><div className="text-[13px] text-ag-muted">{d}</div></div>
            </li>
          ))}
        </ol>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="need-h" className="flex flex-col gap-3">
              <div className="flex items-baseline gap-3">
                <h2 id="need-h" className="text-[19px] font-semibold">Needs your decision</h2>
                {waiting.length > 3 && <Link href="/staff/ai/decisions" className="ml-auto text-[14px] text-ag-accent no-underline">See all {waiting.length}</Link>}
              </div>
              {waiting.length === 0 ? (
                <div className={`${card} flex items-center gap-3 px-5 py-4`}>
                  <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-ag-ok-soft text-[13px] font-bold text-ag-ok">✓</span>
                  <div><div className="font-medium">You’re all caught up</div><div className="text-[14px] text-ag-muted">When an agent suggests a change, it will wait for you here.</div></div>
                </div>
              ) : (
                waiting.slice(0, 3).map((p) => <DecisionCard key={p.id} d={toDecisionView(p)} />)
              )}
            </section>

            {working.length > 0 && (
              <section aria-labelledby="work-h" className="flex flex-col gap-3">
                <h2 id="work-h" className="text-[19px] font-semibold">Working on it now</h2>
                {working.map((t) => (
                  <Link key={t.id} href={`/staff/ai/tasks/${t.id}`} className={`${card} flex items-center gap-3 px-5 py-4 text-ag-text no-underline`}>
                    <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-ag-accent" />
                    <span className="flex-1 font-medium">“{t.question}”</span>
                    <span className="text-[14px] text-ag-accent">Watch progress →</span>
                  </Link>
                ))}
              </section>
            )}

            <section aria-labelledby="recent-h" className="flex flex-col gap-3">
              <div className="flex items-baseline gap-3">
                <h2 id="recent-h" className="text-[19px] font-semibold">Recent tasks</h2>
                <Link href="/staff/ai/tasks" className="ml-auto text-[14px] text-ag-accent no-underline">All my tasks</Link>
              </div>
              {recent.length === 0 ? (
                <p className="text-[14px] text-ag-muted">Nothing yet. Try one of the example questions above.</p>
              ) : (
                <div className={card}>
                  {recent.map((t, i) => {
                    const m = STATE_META[t.state];
                    return (
                      <Link key={t.id} href={`/staff/ai/tasks/${t.id}`} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-ag-text no-underline hover:bg-ag-sunken ${i ? "border-t border-ag-line" : ""}`}>
                        <span className="min-w-0 flex-[1_1_300px] truncate font-medium">“{t.question}”</span>
                        <StatusDot {...m} />
                        <span className="w-12 text-right text-[13px] text-ag-muted">{timeOf(t.createdAt)}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <aside className="flex flex-col gap-5">
            <section aria-labelledby="today-h" className={`${card} p-5`}>
              <h2 id="today-h" className="text-[15px] font-semibold">Last 24 hours</h2>
              <dl className="mt-3 grid grid-cols-3 divide-x divide-ag-line text-center">
                {[["Answered", stats.answered], ["Waiting", stats.waiting], ["Approved", stats.approved]].map(([l, v]) => (
                  <div key={l as string}><dd className="text-[24px] font-semibold">{v}</dd><dt className="text-[13px] text-ag-muted">{l}</dt></div>
                ))}
              </dl>
              <Link href="/staff/ai/activity" className="mt-4 inline-block text-[14px] text-ag-accent no-underline hover:underline">Open the Activity log</Link>
            </section>
            <section aria-labelledby="who-h" className={`${card} p-5`}>
              <h2 id="who-h" className="text-[15px] font-semibold">Who does what</h2>
              <ul className="mt-3 flex flex-col gap-3">
                {WHO.map((w) => (
                  <li key={w.agent} className="flex gap-3">
                    <AgentChip agent={w.agent} size={28} />
                    <div className="text-[14px]"><div>{w.checks}</div><div className="text-[13px] text-ag-muted">Can suggest: {w.suggests}</div></div>
                  </li>
                ))}
              </ul>
              <Link href="/staff/ai/agents" className="mt-3 inline-block text-[14px] text-ag-accent no-underline">More about the agents</Link>
            </section>
            <Link href="?tour=1" className={`${card} block p-5 text-[14px] text-ag-text no-underline hover:bg-ag-sunken`}>New here? <span className="text-ag-accent">Take the 1-minute tour</span></Link>
            <section className="rounded-[14px] bg-ag-sunken p-5 text-[14px]">
              <h2 className="font-semibold">Agents can’t</h2>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-ag-muted">
                <li>change anything without your approval</li>
                <li>delete students or payments</li>
                <li>change marks or prices</li>
                <li>see passwords</li>
              </ul>
            </section>
          </aside>
        </div>
      </Page>
    </>
  );
}
