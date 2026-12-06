import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { listDecisions } from "@/server/ai/queries";
import { Page, PageHead, StatusDot, TopBar, card, timeOf, dayLabel } from "@/components/agentic/bits";
import { DecisionCard } from "@/components/agentic/decision-card";
import { toDecisionView } from "@/components/agentic/decision-view";
import { DECISION_META } from "@/components/agentic/meta";

export const metadata = { title: "Needs my decision" };

export default async function DecisionsPage({ searchParams }: PageProps<"/staff/ai/decisions">) {
  await requireStaff();
  const tab = (await searchParams).tab === "decided" ? "decided" : "waiting";
  const [waiting, decided] = await Promise.all([listDecisions("waiting"), tab === "decided" ? listDecisions("decided") : Promise.resolve([])]);

  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "Needs my decision" }]} />
      <Page wide>
        <PageHead title="Needs my decision" sub="Changes the agents suggested. Nothing happens until someone approves. Any staff member can decide." />
        <div role="tablist" aria-label="Show" className="flex gap-1.5">
          {[["waiting", `Waiting ${waiting.length}`], ["decided", "Decided"]].map(([id, label]) => (
            <Link key={id} role="tab" aria-selected={tab === id} href={id === "waiting" ? "/staff/ai/decisions" : "/staff/ai/decisions?tab=decided"} className={`inline-flex h-10 items-center rounded-full border px-4 text-[14px] no-underline ${tab === id ? "border-ag-text bg-ag-text text-ag-bg" : "border-ag-line2 bg-ag-surface text-ag-text"}`}>{label}</Link>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-3">
            {tab === "waiting" && (waiting.length === 0 ? (
              <div className={`${card} px-6 py-10 text-center`}>
                <div aria-hidden className="mx-auto flex size-10 items-center justify-center rounded-full bg-ag-ok-soft text-[18px] font-bold text-ag-ok">✓</div>
                <h2 className="mt-3 text-[18px] font-semibold">You’re all caught up</h2>
                <p className="mt-1 text-ag-muted">No changes are waiting. Suggestions appear here as soon as an agent makes one.</p>
              </div>
            ) : waiting.map((p) => <DecisionCard key={p.id} d={toDecisionView(p)} />))}

            {tab === "decided" && (decided.length === 0 ? (
              <p className={`${card} px-5 py-6 text-center text-ag-muted`}>Nothing decided yet.</p>
            ) : (
              <div className={card}>
                {decided.map((p, i) => (
                  <div key={p.id} className={`flex flex-wrap gap-x-4 gap-y-1 px-5 py-4 ${i ? "border-t border-ag-line" : ""}`}>
                    <div className="min-w-0 flex-[1_1_320px]">
                      <div className="font-medium">{p.summary}</div>
                      <div className="text-[13px] text-ag-muted">{p.decidedBy?.name} · {p.decidedAt && `${dayLabel(p.decidedAt)} ${timeOf(p.decidedAt)}`}{p.decisionReason && <> · “{p.decisionReason}”</>}{p.status === "FAILED" && <> · {p.resultMessage}</>}</div>
                    </div>
                    <StatusDot {...DECISION_META[p.status]} />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <aside className={`${card} h-fit p-5`}>
            <h2 className="text-[15px] font-semibold">What happens when you approve</h2>
            <ol className="mt-3 flex flex-col gap-3 text-[14px]">
              {["The registry checks its own rules again, exactly as if you made the change yourself.", "If the rules allow it, the change is saved under your name, with your reason.", "It's recorded in the Activity log. If the rules refuse, nothing changes and you're told why."].map((t, i) => (
                <li key={i} className="flex gap-3"><span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ag-sunken text-[12px] font-semibold">{i + 1}</span><span>{t}</span></li>
              ))}
            </ol>
          </aside>
        </div>
      </Page>
    </>
  );
}
