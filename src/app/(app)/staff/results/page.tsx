import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FilterForm, PendingArea, PendingLink } from "@/components/pending-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { paginate, pageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { resultsOverview } from "@/server/results";
import { referenceData } from "@/server/students";
import { ReleaseControls } from "../students/[id]/actions";

type Row = Awaited<ReturnType<typeof resultsOverview>>[number];

/** Filter tabs (D-124): "To decide" first, so staff see who still needs a publish/withhold decision. */
const TABS: { id: string; label: string; match: (r: Row) => boolean }[] = [
  { id: "todo", label: "To decide", match: (r) => r.draft > 0 },
  { id: "withheld", label: "Withheld", match: (r) => r.withheld > 0 },
  { id: "flagged", label: "Overdue fees", match: (r) => r.overdueFees },
  { id: "all", label: "All", match: () => true },
];

const inputCls = "h-8 rounded-lg border border-input bg-background px-2.5 text-sm";

const REASON: Record<string, string> = {
  FEES_OUTSTANDING: "Fees outstanding",
  ACADEMIC_MISCONDUCT: "Misconduct investigation",
  MITIGATING_CIRCUMSTANCES: "Mitigating circumstances",
  ADMINISTRATIVE: "Administrative",
  OTHER: "Other",
};

export default async function ResultsPage(props: PageProps<"/staff/results">) {
  const sp = await props.searchParams;
  const [all, ref] = await Promise.all([resultsOverview(), referenceData()]);
  // Search + filters (D-156, D-157), same set as the Students page: name / Student ID / programme text, programme,
  // status, academic year. Tab counts follow them; the summary tiles stay whole-registry.
  const get = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string).trim() : "");
  const f = { q: get("q"), programmeId: get("programmeId"), status: get("status"), academicYearId: get("academicYearId") };
  const needle = f.q.toLowerCase().replace(/\s+/g, " ");
  const found = all.filter((r) =>
    (!needle || [r.fullName, r.studentNumber, r.programme].some((v) => v.toLowerCase().includes(needle))) &&
    (!f.programmeId || r.programmeId === f.programmeId) &&
    (!f.status || r.status === f.status) &&
    (!f.academicYearId || String(r.academicYearId) === f.academicYearId));
  const filtered = Object.values(f).some(Boolean);
  /** Same filters, another tab (tabs, "See all"). */
  const hrefFor = (tabId: string) => {
    const u = new URLSearchParams({ tab: tabId });
    for (const [k, v] of Object.entries(f)) if (v) u.set(k, v);
    return `/staff/results?${u}`;
  };
  const counts = Object.fromEntries(TABS.map((t) => [t.id, found.filter(t.match).length]));
  const overall = Object.fromEntries(TABS.map((t) => [t.id, all.filter(t.match).length]));
  // Default to "To decide" while anything is waiting; otherwise show everyone.
  const tab = TABS.find((t) => t.id === sp.tab) ?? (counts.todo ? TABS[0] : TABS[3]);
  const { items: rows, info } = paginate(found.filter(tab.match), pageParam(sp.page));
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
        <Tile label="Waiting to publish" value={totals.draft} sub={`${overall.todo} ${overall.todo === 1 ? "student" : "students"} to decide`} dot="bg-amber-500" />
        <Tile label="Published" value={totals.published} sub="students can see these marks" dot="bg-emerald-600" />
        <Tile label="Withheld" value={totals.withheld} sub={`${overall.withheld} ${overall.withheld === 1 ? "student" : "students"} see a notice`} dot="bg-slate-400" />
        <Tile label="Overdue fees" value={overall.flagged} sub="students flagged before publishing" dot="bg-[#e0625a]" tone={overall.flagged ? "text-destructive" : undefined} />
      </section>

      <section aria-labelledby="list-h" className="rounded-2xl border bg-card p-5 sm:p-6">
        <div>
          <h2 id="list-h" className="text-lg font-bold">Students with grades</h2>
          <p className="text-sm text-muted-foreground">Overdue fees are flagged before publishing. Staff decide; nothing is withheld automatically.</p>
        </div>
        {/* D-157: same filter row as the Students page (search + programme + status + year, Filter, Clear). */}
        <FilterForm action="/staff/results" role="search" className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-64 flex-1">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" name="q" defaultValue={f.q} key={`q-${f.q}`} placeholder="Search name, Student ID or programme" aria-label="Search" className={`${inputCls} w-full pl-8`} />
          </div>
          <select name="programmeId" defaultValue={f.programmeId} key={`p-${f.programmeId}`} aria-label="Programme" className={inputCls}>
            <option value="">All programmes</option>
            {ref.programmes.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.name}</option>)}
          </select>
          <select name="status" defaultValue={f.status} key={`s-${f.status}`} aria-label="Status" className={inputCls}>
            <option value="">All statuses</option>
            {["ENROLLED", "DEFERRED", "WITHDRAWN", "COMPLETED"].map((st) => <option key={st} value={st}>{st[0] + st.slice(1).toLowerCase()}</option>)}
          </select>
          <select name="academicYearId" defaultValue={f.academicYearId} key={`y-${f.academicYearId}`} aria-label="Academic year" className={inputCls}>
            <option value="">All years</option>
            {ref.years.map((y) => <option key={y.id} value={String(y.id)}>{y.label}</option>)}
          </select>
          {tab.id !== "todo" && <input type="hidden" name="tab" value={tab.id} />}
          <button className={buttonVariants({ variant: "secondary" })}>Filter</button>
          {filtered && <PendingLink href={`/staff/results?tab=${tab.id}`} className={buttonVariants({ variant: "ghost" })}>Clear</PendingLink>}
        </FilterForm>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <nav aria-label="Filter students" className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const on = t.id === tab.id;
              return (
                <PendingLink
                  key={t.id}
                  href={hrefFor(t.id)}
                  aria-current={on ? "page" : undefined}
                  className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
                >
                  {t.label}<span className={cn("tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>{counts[t.id]}</span>
                </PendingLink>
              );
            })}
          </nav>
        </div>

        <PendingArea className="mt-5">
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {all.length === 0 ? "No grades entered yet."
                : filtered ? <>No students match these filters{tab.id !== "all" && counts.all > 0 ? <> in this list. <PendingLink href={hrefFor("all")} className="font-semibold text-primary hover:underline">See all {counts.all}</PendingLink></> : "."}</>
                : tab.id === "todo" ? "Nothing waiting: every mark has been published or withheld." : "No students in this list."}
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
        </PendingArea>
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
