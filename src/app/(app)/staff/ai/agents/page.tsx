import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { agentActivityToday } from "@/server/ai/queries";
import { AgentChip, Page, PageHead, TopBar, card } from "@/components/agentic/bits";
import { AGENT_META } from "@/components/agentic/meta";

export const metadata = { title: "Agents" };

const AGENTS = [
  { id: "students", purpose: "Who is enrolled, on what, and their status.", looks: ["Student details and ID", "Programme and year", "Status: enrolled, deferred, withdrawn"], suggests: ["Changing a status (with a reason)"], never: "deletes a student or changes their personal details.", tryQ: "Who is deferred this year?" },
  { id: "fees", purpose: "What each student owes, has paid, and is late on.", looks: ["Balances and payment plans", "Payments received", "Overdue instalments"], suggests: ["Recording a payment you received"], never: "changes a price, deletes a payment, or takes more than is owed.", tryQ: "Who is more than 30 days overdue?" },
  { id: "assessments", purpose: "Deadlines, hand-ins and late work.", looks: ["Assessments and deadlines", "Who handed in, and when", "Late or missing work"], suggests: ["Nothing. It only looks things up."], never: "opens, edits or deletes a student's file.", tryQ: "Which late work isn't graded yet?" },
  { id: "results", purpose: "Grades and what students can see.", looks: ["Grades and grade bands", "Published or withheld", "Results ready to publish"], suggests: ["Publishing results", "Withholding results (with a reason)"], never: "changes a mark.", tryQ: "What's ready to publish?" },
];

export default async function AgentsPage() {
  await requireStaff();
  const today = await agentActivityToday();
  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "Agents" }]} />
      <Page wide>
        <PageHead title="Agents" sub="Each agent looks after one part of the registry. They can all look things up. Some can suggest a change, which only happens if you approve it." />
        <section aria-labelledby="flow-h" className={`${card} px-5 py-5`}>
          <h2 id="flow-h" className="mb-4 text-[17px] font-semibold">How they work together</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-[1_1_150px] rounded-[10px] border border-ag-line2 px-3.5 py-3"><div className="font-semibold">You</div><div className="text-[13px] text-ag-muted">ask a question</div></div>
            <span aria-hidden className="text-[20px] text-ag-muted">→</span>
            <div className="flex-[1_1_170px] rounded-[10px] border border-ag-o bg-ag-o-soft px-3.5 py-3"><div className="font-semibold text-ag-o">Coordinator</div><div className="text-[13px] text-ag-muted">splits it into jobs</div></div>
            <span aria-hidden className="text-[20px] text-ag-muted">→</span>
            <div className="grid flex-[2_1_260px] grid-cols-2 gap-1.5">
              {AGENTS.map((a) => <div key={a.id} className={`rounded-lg px-2.5 py-2 text-[13px] font-semibold ${AGENT_META[a.id].bg} ${AGENT_META[a.id].fg}`}>{AGENT_META[a.id].name}</div>)}
            </div>
            <span aria-hidden className="text-[20px] text-ag-muted">→</span>
            <div className="flex-[1_1_170px] rounded-[10px] border-2 border-ag-accent px-3 py-2.5"><div className="font-semibold">Back to you</div><div className="text-[13px] text-ag-muted">an answer, and any change to approve</div></div>
          </div>
        </section>

        <div className="grid gap-[18px] md:grid-cols-2">
          {AGENTS.map((a) => (
            <article key={a.id} className={`${card} flex flex-col gap-3.5 p-5`}>
              <div className="flex items-center gap-3">
                <AgentChip agent={a.id} size={42} />
                <div className="flex-1"><h2 className="text-[19px] font-semibold">{AGENT_META[a.id].name} agent</h2><div className="text-[14px] text-ag-muted">{a.purpose}</div></div>
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div><div className="mb-1 text-[13px] font-semibold">Looks at</div><ul className="flex list-disc flex-col gap-0.5 pl-[18px] text-[14px] text-ag-muted">{a.looks.map((l) => <li key={l}>{l}</li>)}</ul></div>
                <div><div className="mb-1 text-[13px] font-semibold">Can suggest <span className="font-normal text-ag-muted">(you approve)</span></div><ul className="flex list-disc flex-col gap-0.5 pl-[18px] text-[14px] text-ag-muted">{a.suggests.map((l) => <li key={l}>{l}</li>)}</ul></div>
              </div>
              <div className="rounded-lg bg-ag-sunken px-3 py-2.5 text-[14px]"><span className="font-semibold">Never: </span><span className="text-ag-muted">{a.never}</span></div>
              <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-ag-line pt-3">
                <span className="text-[13px] text-ag-muted">Helped with {today[a.id] ?? 0} task{today[a.id] === 1 ? "" : "s"} in the last 24 hours</span>
                <Link href="/staff/ai" className="ml-auto inline-flex min-h-10 items-center rounded-full border border-ag-line2 px-3.5 text-[14px] text-ag-text no-underline hover:bg-ag-sunken">Try: “{a.tryQ}”</Link>
              </div>
            </article>
          ))}
        </div>
        <p className="text-[14px] text-ag-muted">Agents see only what a staff account can see, and never passwords. Every lookup is listed on the task it was for.</p>
      </Page>
    </>
  );
}
