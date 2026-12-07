import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { resultsOverview } from "@/server/results";
import { ReleaseControls } from "../students/[id]/actions";

type Row = Awaited<ReturnType<typeof resultsOverview>>[number];

/** Filter tabs (D-124): "To decide" first, so staff see who still needs a publish/withhold decision. */
const TABS: { id: string; label: string; match: (r: Row) => boolean }[] = [
  { id: "todo", label: "To decide", match: (r) => r.draft > 0 },
  { id: "withheld", label: "Withheld", match: (r) => r.withheld > 0 },
  { id: "flagged", label: "Overdue fees", match: (r) => r.overdueFees },
  { id: "all", label: "All", match: () => true },
];

const REASON: Record<string, string> = {
  FEES_OUTSTANDING: "Fees outstanding",
  ACADEMIC_MISCONDUCT: "Misconduct investigation",
  MITIGATING_CIRCUMSTANCES: "Mitigating circumstances",
  ADMINISTRATIVE: "Administrative",
  OTHER: "Other",
};

export default async function ResultsPage(props: PageProps<"/staff/results">) {
  const sp = await props.searchParams;
  const all = await resultsOverview();
  const counts = Object.fromEntries(TABS.map((t) => [t.id, all.filter(t.match).length]));
  // Default to "To decide" while anything is waiting; otherwise show everyone.
  const tab = TABS.find((t) => t.id === sp.tab) ?? (counts.todo ? TABS[0] : TABS[3]);
  const { items: rows, info } = paginate(all.filter(tab.match), pageParam(sp.page));
  const sum = (k: "draft" | "published" | "withheld") => all.reduce((n, r) => n + r[k], 0);
  const totals = { draft: sum("draft"), published: sum("published"), withheld: sum("withheld") };

  return (
    <div className="grid gap-6">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Results" }]} />
        <h1 className="text-3xl font-bold tracking-tight text-primary">Results release</h1>
        <p className="text-sm text-muted-foreground">Publish or withhold results per student. Students only ever see published marks; withheld results show a notice to contact the Registry.</p>
      </div>

      {/* ── Key figures ── */}
      <section aria-label="Summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Waiting to publish" value={totals.draft} sub={`${counts.todo} ${counts.todo === 1 ? "student" : "students"} to decide`} dot="bg-amber-500" />
        <Tile label="Published" value={totals.published} sub="students can see these marks" dot="bg-emerald-600" />
        <Tile label="Withheld" value={totals.withheld} sub={`${counts.withheld} ${counts.withheld === 1 ? "student" : "students"} see a notice`} dot="bg-slate-400" />
        <Tile label="Overdue fees" value={counts.flagged} sub="students flagged before publishing" dot="bg-[#e0625a]" tone={counts.flagged ? "text-destructive" : undefined} />
      </section>

      <section aria-labelledby="list-h" className="rounded-2xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="list-h" className="text-lg font-bold">Students with grades</h2>
            <p className="text-sm text-muted-foreground">Overdue fees are flagged before publishing. Staff decide; nothing is withheld automatically.</p>
          </div>
          <nav aria-label="Filter students" className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const on = t.id === tab.id;
              return (
                <Link
                  key={t.id}
                  href={`/staff/results?tab=${t.id}`}
                  aria-current={on ? "page" : undefined}
                  className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
                >
                  {t.label}<span className={cn("tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>{counts[t.id]}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-5">
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {all.length === 0 ? "No grades entered yet." : tab.id === "todo" ? "Nothing waiting: every mark has been published or withheld." : "No students in this list."}
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {rows.map((r) => {
                const initials = r.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
                return (
                  <li key={r.id} className={cn("grid gap-4 p-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:items-center", r.draft > 0 && "bg-amber-500/[0.04]")}>
                    {/* Who */}
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-registry-tint text-sm font-bold text-primary" aria-hidden>{initials}</span>
                      <div className="min-w-0">
                        <Link href={`/staff/students/${r.id}`} className="font-semibold hover:underline">{r.fullName}</Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="tabular-nums">{r.studentNumber} · {r.programme}</span>
                          {r.status !== "ENROLLED" && <StatusBadge status={r.status} />}
                          {r.overdueFees && <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive">Overdue fees</span>}
                        </div>
                      </div>
                    </div>

                    {/* Where their marks are: only the non-zero states, as chips (D-125: a bar was always one colour) */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-1.5 text-xs font-medium tabular-nums">
                        {r.draft > 0 && <Chip className="bg-amber-500/15 text-amber-800 dark:text-amber-300">{r.draft} draft</Chip>}
                        {r.published > 0 && <Chip className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">{r.published} published</Chip>}
                        {r.withheld > 0 && <Chip className="bg-slate-500/15 text-slate-700 dark:text-slate-300">{r.withheld} withheld</Chip>}
                      </div>
                      {r.withheldReason && <p className="mt-1 text-xs text-muted-foreground">Withheld: {REASON[r.withheldReason] ?? r.withheldReason}</p>}
                    </div>

                    {/* Decision */}
                    <ReleaseControls compact studentId={r.id} draft={r.draft} published={r.published} withheld={r.withheld} overdueFees={r.overdueFees} />
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4"><Pagination info={info} path="/staff/results" params={sp} noun="students" /></div>
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value, sub, dot, tone }: { label: string; value: number; sub: string; dot: string; tone?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><span className={cn("size-2 rounded-full", dot)} aria-hidden />{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2.5", className)}>{children}</span>;
}
