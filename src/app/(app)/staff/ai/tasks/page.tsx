import { FilterForm, PendingArea, PendingLink } from "@/components/pending-nav";
import Link from "next/link";
import { pageStaff } from "@/lib/session";
import { listTasks, type TaskState } from "@/server/ai/queries";
import { AgentChip, Page, PageHead, StatusDot, TopBar, btnPrimary, byDay, card, field, timeOf } from "@/components/agentic/bits";
import { LiveRefresh } from "@/components/agentic/live-refresh";
import { STATE_META } from "@/components/agentic/meta";

export const metadata = { title: "My tasks" };

const TABS: { id: string; label: string; match: (s: TaskState) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "need", label: "Needs your decision", match: (s) => s === "need" },
  { id: "done", label: "Answered", match: (s) => s === "done" },
  { id: "fail", label: "Couldn't finish", match: (s) => s === "fail" },
];

export default async function TasksPage({ searchParams }: PageProps<"/staff/ai/tasks">) {
  const staff = await pageStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tab = TABS.find((t) => t.id === sp.tab) ?? TABS[0];
  const all = await listTasks(staff.id, { q: q || undefined });
  const rows = all.filter((t) => tab.match(t.state));
  const href = (id: string) => `/staff/ai/tasks?${new URLSearchParams({ ...(q ? { q } : {}), ...(id !== "all" ? { tab: id } : {}) })}`;

  return (
    <>
      <TopBar trail={[{ label: "AI assistant", href: "/staff/ai" }, { label: "My tasks" }]} />
      <LiveRefresh active={all.some((t) => t.state === "working")} />
      <Page>
        <PageHead title="My tasks" sub="Everything you've asked the agents. Open any task to see the answer again." action={<Link href="/staff/ai" className={btnPrimary}>+ Ask something new</Link>} />
        <div className="flex flex-wrap items-center gap-3">
          <FilterForm action="/staff/ai/tasks" className="flex flex-[1_1_320px]" role="search">
            <label htmlFor="q" className="sr-only">Search your tasks</label>
            <input id="q" name="q" defaultValue={q} placeholder="Search by words in the question" className={`${field} w-full`} />
            {tab.id !== "all" && <input type="hidden" name="tab" value={tab.id} />}
          </FilterForm>
          <div role="tablist" aria-label="Filter" className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const on = t.id === tab.id;
              const n = all.filter((x) => t.match(x.state)).length;
              return (
                <PendingLink key={t.id} role="tab" aria-selected={on} href={href(t.id)} className={`inline-flex h-10 items-center rounded-full border px-3.5 text-[14px] no-underline ${on ? "border-ag-text bg-ag-text text-ag-bg" : "border-ag-line2 bg-ag-surface text-ag-text"}`}>
                  {t.label} <span className="ml-1 opacity-75">{n}</span>
                </PendingLink>
              );
            })}
          </div>
        </div>

        <PendingArea className="flex flex-col gap-6">
        {rows.length === 0 ? (
          <p className={`${card} px-5 py-6 text-center text-ag-muted`}>{q ? `No tasks match “${q}”.` : "No tasks here yet."}</p>
        ) : (
          byDay(rows, (t) => t.createdAt).map((g) => (
            <section key={g.label} className="flex flex-col gap-2">
              <h2 className="text-[14px] font-semibold text-ag-muted">{g.label}</h2>
              <div className={card}>
                {g.items.map((t, i) => (
                  <Link key={t.id} href={`/staff/ai/tasks/${t.id}`} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-[18px] py-4 text-ag-text no-underline hover:bg-ag-sunken ${i ? "border-t border-ag-line" : ""}`}>
                    <div className="min-w-0 flex-[1_1_340px]">
                      <div className="font-medium">“{t.question}”</div>
                      <div className="mt-0.5 truncate text-[13px] text-ag-muted">{t.result}</div>
                    </div>
                    <div className="flex gap-1">{t.agents.map((a) => <AgentChip key={a} agent={a} />)}</div>
                    <span className="w-[190px]"><StatusDot {...STATE_META[t.state]} label={t.changeMade && t.state === "done" ? "Answered · change made" : STATE_META[t.state].label} /></span>
                    <span className="w-14 text-right text-[13px] text-ag-muted">{timeOf(t.createdAt)}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))
        )}
        </PendingArea>
        <p className="text-[14px] text-ag-muted">Decisions on suggested changes stay in the <Link href="/staff/ai/activity" className="text-ag-accent no-underline">Activity log</Link> for good.</p>
      </Page>
    </>
  );
}
