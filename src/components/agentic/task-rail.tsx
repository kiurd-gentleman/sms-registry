import Link from "next/link";
import { Plus } from "lucide-react";
import type { listTasks } from "@/server/ai/queries";
import { byDay, card, timeOf } from "@/components/agentic/bits";
import { STATE_META } from "@/components/agentic/meta";

type Row = Awaited<ReturnType<typeof listTasks>>[number];

/**
 * Task list beside a task (D-107), like a chat history: switch tasks without going back to My tasks.
 * Left column from lg (sticky, scrolls on its own); below the task on narrower ones.
 */
export function TaskRail({ tasks, currentId, more }: { tasks: Row[]; currentId: string; more: boolean }) {
  return (
    <nav aria-label="My tasks" className={`${card} flex flex-col overflow-hidden lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)]`}>
      <div className="flex items-center justify-between gap-2 border-b border-ag-line px-4 py-3">
        <h2 className="text-[15px] font-semibold">My tasks</h2>
        <Link href="/staff/ai" className="inline-flex h-8 items-center gap-1 rounded-lg bg-ag-accent px-2.5 text-[13px] font-semibold text-ag-on-accent no-underline hover:brightness-110">
          <Plus className="size-3.5" aria-hidden />New
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {tasks.length === 0 && <p className="px-2 py-3 text-[14px] text-ag-muted">No tasks yet.</p>}
        {byDay(tasks, (t) => t.createdAt).map((g) => (
          <section key={g.label} className="mb-2 last:mb-0">
            <h3 className="px-2 pt-1 pb-1.5 text-[12px] font-semibold tracking-wide text-ag-muted uppercase">{g.label}</h3>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((t) => {
                const on = t.id === currentId;
                const m = STATE_META[t.state];
                return (
                  <li key={t.id}>
                    <Link
                      href={`/staff/ai/tasks/${t.id}`}
                      aria-current={on ? "page" : undefined}
                      className={`flex items-start gap-2.5 rounded-lg px-2 py-2 no-underline transition-colors ${on ? "bg-ag-accent-soft text-ag-text ring-1 ring-ag-accent/30" : "text-ag-text hover:bg-ag-sunken"}`}
                    >
                      <span title={m.label} className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${m.bg} ${m.fg}`}>
                        <span aria-hidden>{m.icon}</span><span className="sr-only">{m.label}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`line-clamp-2 text-[14px] leading-snug ${on ? "font-semibold" : ""}`}>{t.question}</span>
                        <span className="text-[12px] text-ag-muted tabular-nums">{timeOf(t.createdAt)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {more && (
        <Link href="/staff/ai/tasks" className="border-t border-ag-line px-4 py-2.5 text-center text-[13px] font-medium text-ag-accent no-underline hover:bg-ag-sunken">
          All my tasks
        </Link>
      )}
    </nav>
  );
}
