import { FilterForm, PendingArea } from "@/components/pending-nav";
import Link from "next/link";
import { pageStaff } from "@/lib/session";
import { activityLog } from "@/server/ai/queries";
import { Page, PageHead, TopBar, byDay, card, field, timeOf } from "@/components/agentic/bits";
import { DECISION_META } from "@/components/agentic/meta";
import { AGENT_META } from "@/components/agentic/meta";

export const metadata = { title: "Activity log" };

export default async function ActivityPage({ searchParams }: PageProps<"/staff/ai/activity">) {
  const staff = await pageStaff();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const days = [7, 30, 365].includes(Number(str("days"))) ? Number(str("days")) : 30;
  const rows = await activityLog({ q: str("q") || undefined, status: str("status") || undefined, mine: str("by") === "me", days }, staff.id);

  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "Activity log" }]} />
      <Page>
        <PageHead title="Activity log" sub="Every decision made in Agentic UI: what changed, who decided, and why. Nobody can edit or delete this list." />
        <FilterForm action="/staff/ai/activity" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-end gap-2.5">
          <div className="flex flex-col gap-1"><label htmlFor="f1" className="text-[13px] text-ag-muted">Student</label><input id="f1" name="q" defaultValue={str("q")} placeholder="Name or ID" className={field} /></div>
          <div className="flex flex-col gap-1"><label htmlFor="f2" className="text-[13px] text-ag-muted">What happened</label>
            <select id="f2" name="status" defaultValue={str("status")} className={field}><option value="">Everything</option><option value="APPROVED">Approved</option><option value="REJECTED">Not changed</option><option value="FAILED">Stopped by the registry</option></select></div>
          <div className="flex flex-col gap-1"><label htmlFor="f3" className="text-[13px] text-ag-muted">Decided by</label>
            <select id="f3" name="by" defaultValue={str("by")} className={field}><option value="">Anyone</option><option value="me">Me</option></select></div>
          <div className="flex flex-col gap-1"><label htmlFor="f4" className="text-[13px] text-ag-muted">When</label>
            <select id="f4" name="days" defaultValue={String(days)} className={field}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="365">Last year</option></select></div>
          <button className="h-11 rounded-lg border border-ag-line2 bg-ag-surface px-4 text-[14px] text-ag-text">Show</button>
        </FilterForm>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ag-muted">
          <span><span className="font-bold text-ag-ok">✓</span> Approved and saved</span>
          <span><span className="font-bold">–</span> Not changed</span>
          <span><span className="font-bold text-ag-bad">!</span> Approved, but stopped by the registry’s rules</span>
        </div>

        <PendingArea className="flex flex-col gap-6">
        {rows.length === 0 ? (
          <p className={`${card} px-5 py-6 text-center text-ag-muted`}>No decisions match these filters.</p>
        ) : (
          byDay(rows, (r) => r.decidedAt!).map((g) => (
            <section key={g.label} className="flex flex-col gap-2">
              <h2 className="text-[14px] font-semibold text-ag-muted">{g.label}</h2>
              <ol className={card}>
                {g.items.map((r, i) => {
                  const m = DECISION_META[r.status];
                  return (
                    <li key={r.id} className={`grid grid-cols-[52px_28px_minmax(0,1fr)] gap-3 px-[18px] py-4 ${i ? "border-t border-ag-line" : ""}`}>
                      <span className="pt-0.5 text-[13px] text-ag-muted">{timeOf(r.decidedAt!)}</span>
                      <span aria-hidden className={`flex size-[26px] items-center justify-center rounded-full text-[13px] font-bold ${m.bg} ${m.fg}`}>{m.icon}</span>
                      <div className="min-w-0">
                        <div className="font-medium">{r.summary}</div>
                        <div className="mt-0.5 text-[14px] text-ag-muted">{m.label} by <span className="text-ag-text">{r.decidedBy?.name}</span>{r.decisionReason && <> · Reason: “{r.decisionReason}”</>}{r.status === "FAILED" && <> · {r.resultMessage}</>}</div>
                        <div className="mt-1.5 flex flex-wrap gap-3.5 text-[13px]">
                          <Link href={`/staff/ai/tasks/${r.run.id}`} className="text-ag-accent no-underline">Open the task</Link>
                          {r.student && <Link href={`/staff/students/${r.student.id}`} className="text-ag-accent no-underline">Open student</Link>}
                          <span className="text-ag-muted">Suggested by the {AGENT_META[r.agent]?.name} agent</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))
        )}
        </PendingArea>
        <p className="text-[14px] text-ag-muted">Changes made directly in the Registry (not through Agentic UI) are in each student’s own history.</p>
      </Page>
    </>
  );
}
