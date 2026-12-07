import Link from "next/link";
import { notFound } from "next/navigation";
import { pageStaff } from "@/lib/session";
import { aiStatus } from "@/server/ai/connection";
import { AppError } from "@/lib/errors";
import { getTask, listTasks } from "@/server/ai/queries";
import { AskBox } from "@/components/agentic/ask-box";
import { Answer } from "@/components/agentic/answer";
import { AgentChip, Page, StatusDot, TopBar, card, timeOf } from "@/components/agentic/bits";
import { DecisionCard } from "@/components/agentic/decision-card";
import { toDecisionView } from "@/components/agentic/decision-view";
import { TaskRail } from "@/components/agentic/task-rail";
import { LiveRefresh } from "@/components/agentic/live-refresh";
import { AGENT_META, DECISION_META, STATE_META } from "@/components/agentic/meta";

export const metadata = { title: "Task" };

const BANNER = {
  working: { title: "The agents are working on it", text: "This usually takes under a minute. You can leave this page; the answer will be in My tasks.", cls: "border-ag-accent bg-ag-accent-soft" },
  need: { title: "Answered. A change needs your decision", text: "Read the answer, then review the suggested change below. Nothing has changed yet.", cls: "border-ag-warn bg-ag-warn-soft" },
  done: { title: "All done", text: "Here's what the agents found.", cls: "border-ag-ok bg-ag-ok-soft" },
  fail: { title: "Couldn't finish this one", text: "", cls: "border-ag-bad bg-ag-bad-soft" },
} as const;

export default async function TaskPage({ params }: PageProps<"/staff/ai/tasks/[id]">) {
  const staff = await pageStaff();
  const { id } = await params;
  const task = await getTask(id).catch((e) => { if (e instanceof AppError && e.status === 404) notFound(); throw e; });
  const status = await aiStatus();
  const RAIL = 40;
  const mine = await listTasks(staff.id, { take: RAIL + 1 });
  const b = BANNER[task.state];
  const agents = [...new Set(task.steps.map((s) => s.agent))];
  const pending = task.proposals.filter((p) => p.status === "PENDING");
  const decided = task.proposals.filter((p) => p.status !== "PENDING");
  const findings = task.steps.filter((s) => s.kind === "finding");

  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "My tasks", href: "/staff/ai/tasks" }, { label: "Task" }]} />
      <LiveRefresh active={task.state === "working"} />
      <Page wide>
       <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="order-last lg:order-none"><TaskRail tasks={mine.slice(0, RAIL)} currentId={task.id} more={mine.length > RAIL} /></div>
        <div className="flex min-w-0 flex-col gap-6">
        <header>
          <div className="text-[14px] text-ag-muted">{task.staffId === staff.id ? "You asked" : `${task.staff.name} asked`} · {timeOf(task.createdAt)}</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-primary">“{task.question}”</h1>
          {task.followUpOf && (
            <p className="mt-1.5 text-[14px] text-ag-muted">
              Follow-up to <Link href={`/staff/ai/tasks/${task.followUpOf.id}`} className="text-ag-accent no-underline hover:underline">“{task.followUpOf.question}”</Link>
            </p>
          )}
        </header>

        <div role="status" className={`flex items-start gap-3 rounded-[14px] border px-5 py-4 ${b.cls}`}>
          <StatusDot {...STATE_META[task.state]} label="" />
          <div><div className="font-semibold">{b.title}</div><div className="text-[14px] text-ag-muted">{task.state === "fail" ? task.error ?? "Please try again, or ask a narrower question." : b.text}</div></div>
        </div>

        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="prog-h" className={`${card} p-5`}>
              <h2 id="prog-h" className="text-[17px] font-semibold">Progress</h2>
              {task.steps.length === 0 ? (
                <p className="mt-3 text-[14px] text-ag-muted">Starting…</p>
              ) : (
                <ol className="mt-3 flex flex-col">
                  {task.steps.filter((s) => s.kind !== "finding").map((s) => (
                    <li key={s.id} className="flex gap-3 border-t border-ag-line py-2.5 first:border-t-0">
                      <AgentChip agent={s.agent} />
                      <span className={`flex-1 text-[14px] ${s.kind === "error" ? "text-ag-bad" : s.kind === "proposal" ? "font-medium text-ag-warn" : ""}`}>{s.text}</span>
                      <span className="text-[12px] text-ag-muted">{timeOf(s.createdAt)}</span>
                    </li>
                  ))}
                  {task.state === "working" && (
                    <li className="flex items-center gap-3 border-t border-ag-line py-2.5 text-[14px] text-ag-accent"><span aria-hidden className="size-2.5 animate-pulse rounded-full bg-ag-accent" />Still working…</li>
                  )}
                </ol>
              )}
            </section>

            {task.answer && (
              <section aria-labelledby="ans-h" className={`${card} p-6`}>
                <h2 id="ans-h" className="mb-3 text-[19px] font-semibold">Here’s what we found</h2>
                <Answer text={task.answer} />
              </section>
            )}

            {pending.length > 0 && (
              <section aria-labelledby="sug-h" className="flex flex-col gap-3">
                <h2 id="sug-h" className="text-[19px] font-semibold">Suggested change{pending.length > 1 ? "s" : ""}: your decision</h2>
                {pending.map((p) => <DecisionCard key={p.id} d={toDecisionView(p, false)} startOpen={pending.length === 1} />)}
              </section>
            )}

            {decided.length > 0 && (
              <section aria-labelledby="dec-h" className={`${card} p-5`}>
                <h2 id="dec-h" className="text-[17px] font-semibold">Decided</h2>
                <ul className="mt-2">
                  {decided.map((p) => {
                    const m = DECISION_META[p.status];
                    return (
                      <li key={p.id} className="flex flex-wrap gap-x-3 gap-y-1 border-t border-ag-line py-3 first:border-t-0">
                        <span className="flex-[1_1_300px] font-medium">{p.summary}</span>
                        <StatusDot {...m} />
                        <span className="basis-full text-[13px] text-ag-muted">by {p.decidedBy?.name}{p.decisionReason && <> · “{p.decisionReason}”</>}{p.status === "FAILED" && <> · {p.resultMessage}</>}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {findings.length > 0 && (
              <details className={`${card} p-5`}>
                <summary className="cursor-pointer text-[15px] font-semibold">How the agents worked this out</summary>
                <div className="mt-3 flex flex-col gap-4">
                  {findings.map((f) => (
                    <div key={f.id} className="flex gap-3">
                      <AgentChip agent={f.agent} />
                      <div className="min-w-0 flex-1"><div className="text-[13px] text-ag-muted">{AGENT_META[f.agent]?.name} agent reported</div><Answer text={f.text} /></div>
                    </div>
                  ))}
                  <p className="text-[12px] text-ag-muted">For admins: {task.inputTokens.toLocaleString()} input · {task.outputTokens.toLocaleString()} output tokens.</p>
                </div>
              </details>
            )}

            {task.state !== "working" && (
              <section aria-labelledby="fu-h" className="flex flex-col gap-2">
                <h2 id="fu-h" className="text-[15px] font-semibold">Ask a follow-up</h2>
                <AskBox compact enabled={status.enabled} disabledWhy={status.enabled ? undefined : status.why} followUpOf={task.id} placeholder="e.g. Which of them also missed Coursework 1?" />
              </section>
            )}
          </div>

          <aside className="flex flex-col gap-5">
            <section className={`${card} p-5`}>
              <h2 className="text-[15px] font-semibold">Agents on this task</h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                {agents.length === 0 && <li className="text-[14px] text-ag-muted">None yet.</li>}
                {agents.map((a) => <li key={a} className="flex items-center gap-2.5 text-[14px]"><AgentChip agent={a} />{AGENT_META[a]?.name}</li>)}
              </ul>
            </section>
            <section className="rounded-[14px] bg-ag-sunken p-5 text-[14px]">
              <h2 className="font-semibold">Good to know</h2>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-ag-muted">
                <li>Answers come from the registry as it is right now.</li>
                <li>A suggested change only happens if someone approves it.</li>
                <li>Every decision goes in the <Link href="/staff/ai/activity" className="text-ag-accent no-underline">Activity log</Link>.</li>
              </ul>
            </section>
          </aside>
        </div>
        </div>
       </div>
      </Page>
    </>
  );
}
